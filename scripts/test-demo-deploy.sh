#!/usr/bin/env bash
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
#
# Contrôle de contrat du déploiement de démonstration TAKT sur Dockge.
# Le test est volontairement autonome : il ne démarre aucun conteneur et ne
# contacte aucun service externe.
set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RACINE"

COMPOSE="deploy/takt-demo/docker-compose.demo.yml"
NGINX="deploy/takt-demo/nginx.frontend.conf"
INIT_SECRETS="scripts/init-demo-secrets.sh"
WORKFLOW=".github/workflows/deploy-demo-develop.yml"
DOCKERFILE_BACKEND="apps/backend/Dockerfile"

for fichier in "$COMPOSE" "$NGINX" "$INIT_SECRETS" "$WORKFLOW" "$DOCKERFILE_BACKEND"; do
  if [[ ! -f "$fichier" ]]; then
    echo "Livrable de déploiement absent : $fichier" >&2
    exit 1
  fi
done

export IMAGE_TAG=develop
export JWT_ACTIVE_KEY_ID=active
export JWT_PREVIOUS_KEY_IDS=""
export JWT_ISSUER=takt-demo
export JWT_AUDIENCE=takt-api

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
docker compose -f "$COMPOSE" config --format json > "$TMP/compose.json"

python3 - "$COMPOSE" "$NGINX" "$WORKFLOW" "$TMP/compose.json" "$DOCKERFILE_BACKEND" <<'PY'
import json
import pathlib
import re
import sys

compose_path = pathlib.Path(sys.argv[1])
nginx_path = pathlib.Path(sys.argv[2])
workflow_path = pathlib.Path(sys.argv[3])
config = json.loads(pathlib.Path(sys.argv[4]).read_text(encoding="utf-8"))
dockerfile_path = pathlib.Path(sys.argv[5])

services = config["services"]
attendus = {"frontend", "backend", "postgres", "mock-smtp", "watchtower"}
if set(services) != attendus:
    raise SystemExit(f"Services inattendus : {sorted(services)} (attendu {sorted(attendus)})")

for nom, service in services.items():
    if service.get("ports"):
        raise SystemExit(f"Le service {nom} expose des ports hôte : {service['ports']}")

images_attendues = {
    "frontend": "ghcr.io/mdichm/takt-frontend:develop",
    "backend": "ghcr.io/mdichm/takt-backend:develop",
}
for nom, image in images_attendues.items():
    if services[nom].get("image") != image:
        raise SystemExit(f"Image {nom} inattendue : {services[nom].get('image')}")

watchtower = services["watchtower"]
if watchtower.get("image") != "nickfedor/watchtower:latest":
    raise SystemExit(f"Image Watchtower inattendue : {watchtower.get('image')}")
commande_watchtower = watchtower.get("command", [])
if commande_watchtower[:2] != ["--interval", "60"]:
    raise SystemExit(f"Intervalle Watchtower inattendu : {commande_watchtower}")
for option in ("--cleanup", "--label-enable"):
    if option not in commande_watchtower:
        raise SystemExit(f"Option Watchtower requise absente : {option}")
if str(watchtower.get("environment", {}).get("WATCHTOWER_CLEANUP", "")).lower() == "false":
    raise SystemExit("WATCHTOWER_CLEANUP ne doit pas contredire l'option --cleanup")

if set(services["frontend"].get("networks", [])) != {"takt-internal", "proxy-net"}:
    raise SystemExit("Le frontend doit rejoindre takt-internal et proxy-net")
for nom in ("backend", "postgres", "mock-smtp"):
    if set(services[nom].get("networks", [])) != {"takt-internal"}:
        raise SystemExit(f"Le service {nom} doit rester sur takt-internal")
if set(services["watchtower"].get("networks", [])) != {"watchtower-egress"}:
    raise SystemExit("Watchtower doit utiliser uniquement son réseau de sortie")

for nom in ("frontend", "backend", "postgres"):
    if not services[nom].get("healthcheck"):
        raise SystemExit(f"Le healthcheck du service {nom} est absent")
if services["watchtower"].get("healthcheck"):
    raise SystemExit("Watchtower ne doit pas exposer de healthcheck applicatif")

labels = {
    nom: service.get("labels", {})
    for nom, service in services.items()
}
for nom in ("frontend", "backend"):
    if labels[nom].get("com.centurylinklabs.watchtower.enable") != "true":
        raise SystemExit(f"Le label Watchtower de {nom} est absent")
for nom in ("postgres", "mock-smtp", "watchtower"):
    if "com.centurylinklabs.watchtower.enable" in labels[nom]:
        raise SystemExit(f"Le label Watchtower de {nom} ne doit pas être défini")

commande_backend = " ".join(services["backend"].get("command", []))
if "prisma migrate deploy" not in commande_backend:
    raise SystemExit("Le backend doit appliquer les migrations avant son démarrage")
if "seed.ts" in commande_backend or "db seed" in commande_backend:
    raise SystemExit("Le seed ne doit jamais être exécuté automatiquement")

# Les migrations doivent etre bloquantes : si `prisma migrate deploy` echoue,
# le backend ne doit pas demarrer avec un schema incomplet.
if "set -e" not in commande_backend and "&&" not in commande_backend:
    raise SystemExit(
        "Le demarrage du backend doit s'interrompre si `prisma migrate deploy` echoue "
        "(`set -e` ou chaînage `&&` requis)"
    )

# Moteur Prisma hors-ligne : le réseau de demonstration est isole, le binaire
# `schema-engine` doit donc etre embarque dans l'image et reference par une
# variable d'environnement (aucun telechargement depuis binaries.prisma.sh).
dockerfile = dockerfile_path.read_text(encoding="utf-8")
if "PRISMA_SCHEMA_ENGINE_BINARY=/opt/prisma/schema-engine" not in dockerfile:
    raise SystemExit(
        "Le Dockerfile backend doit exporter PRISMA_SCHEMA_ENGINE_BINARY vers le moteur embarque"
    )
if "/opt/prisma/schema-engine" not in dockerfile:
    raise SystemExit("Le Dockerfile backend doit copier le moteur Prisma vers /opt/prisma/schema-engine")
if "--version" not in dockerfile:
    raise SystemExit(
        "Le Dockerfile backend doit verifier l'execution du moteur Prisma (`--version`) "
        "pour echouer au build si le binaire est absent ou non executable"
    )

# Le moteur de couverture est charge dynamiquement par le backend. Son package
# workspace et ses artefacts doivent donc etre presents dans l'image runner,
# exactement comme ceux du moteur de conflits.
for artefact in (
    "/app/packages/charge-engine/dist",
    "/app/packages/charge-engine/package.json",
):
    if artefact not in dockerfile:
        raise SystemExit(
            f"Le Dockerfile backend doit copier {artefact} dans l'image runner"
        )

compose_brut = compose_path.read_text(encoding="utf-8")
for ligne in compose_brut.splitlines():
    correspondance = re.match(r"\s+-\s+([^:]+):", ligne)
    if correspondance and not correspondance.group(1).startswith("./"):
        if correspondance.group(1) != "/var/run/docker.sock":
            raise SystemExit(f"Volume non relatif dans le compose : {correspondance.group(1)}")
for ligne in compose_brut.splitlines():
    correspondance = re.match(r"\s+file:\s+(\S+)", ligne)
    if correspondance and not correspondance.group(1).startswith("./"):
        raise SystemExit(f"Secret non relatif : {correspondance.group(1)}")

nginx = nginx_path.read_text(encoding="utf-8")
if "listen 8080;" not in nginx:
    raise SystemExit("Le frontend de démonstration doit écouter sur le port 8080")
if "http://backend:3000" not in nginx:
    raise SystemExit("Le frontend de démonstration ne proxifie pas vers le backend")
if 'map $http_x_forwarded_proto $takt_forwarded_proto' not in nginx:
    raise SystemExit("Le frontend de démonstration ne restitue pas le protocole HTTP upstream")
if 'add_header Strict-Transport-Security $takt_hsts' not in nginx:
    raise SystemExit("Le frontend de démonstration ne publie pas HSTS")
if 'max-age=31536000' not in nginx:
    raise SystemExit("La durée HSTS doit être de 31536000 secondes")
if 'includeSubDomains' in nginx or 'preload' in nginx:
    raise SystemExit("HSTS ne doit pas includer les sous-domaines ni preload sans validation")

csp_match = re.search(r'Content-Security-Policy\s+"([^"]+)"', nginx)
if not csp_match:
    raise SystemExit("La Content-Security-Policy de démonstration est absente")
directives_csp = {}
for directive in csp_match.group(1).split(";"):
    elements = directive.strip().split()
    if elements:
        directives_csp[elements[0]] = elements[1:]
script_src = directives_csp.get("script-src", [])
if script_src != ["'self'"]:
    raise SystemExit(f"script-src doit être limité à 'self' : {script_src}")
style_src = directives_csp.get("style-src", [])
if style_src != ["'self'", "'unsafe-inline'"]:
    raise SystemExit(f"style-src doit conserver 'self' et 'unsafe-inline' temporairement : {style_src}")

workflow = workflow_path.read_text(encoding="utf-8")
for attendu in (
    "branches: ['develop']",
    "packages: write",
    "ghcr.io/mdichm/takt-frontend",
    "ghcr.io/mdichm/takt-backend",
    "sha-${{ github.sha }}",
    "docker/login-action",
    "docker/build-push-action",
):
    if attendu not in workflow:
        raise SystemExit(f"Contrat GHCR absent du workflow : {attendu}")
for interdit in ("appleboy/ssh-action", "RECETTE_HOST", ":latest"):
    if interdit in workflow:
        raise SystemExit(f"Le workflow contient une construction interdite : {interdit}")
PY

# ------------------------------------------------------------
# Idempotence et permissions du script d'initialisation.
# ------------------------------------------------------------
bash "$INIT_SECRETS" "$TMP/secrets" >/dev/null
PREMIERE_SOMME="$(find "$TMP/secrets" -type f -print0 | sort -z | xargs -0 sha256sum)"
bash "$INIT_SECRETS" "$TMP/secrets" >/dev/null
SECONDE_SOMME="$(find "$TMP/secrets" -type f -print0 | sort -z | xargs -0 sha256sum)"
if [[ "$PREMIERE_SOMME" != "$SECONDE_SOMME" ]]; then
  echo "L'initialisation des secrets n'est pas idempotente." >&2
  exit 1
fi
while IFS= read -r -d '' fichier; do
  permissions="$(stat -c '%a' "$fichier")"
  if [[ "$permissions" != "600" ]]; then
    echo "Permissions trop larges pour $fichier : $permissions" >&2
    exit 1
  fi
done < <(find "$TMP/secrets" -type f -print0)

echo "Contrôle du déploiement de démonstration TAKT : OK"
