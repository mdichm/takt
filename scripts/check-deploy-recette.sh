#!/usr/bin/env bash
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
#
# Vérifie le contrat du déploiement de recette éphémère par Docker Compose.
set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RACINE"

COMPOSE="docker-compose.recette.yml"
WORKFLOW=".github/workflows/deploy-recette.yml"
WORKFLOW_CI=".github/workflows/ci.yml"
FRONTEND_DOCKERFILE="apps/frontend/Dockerfile"

[[ -f "$COMPOSE" ]] || { echo "Fichier $COMPOSE absent." >&2; exit 1; }
[[ -f "$WORKFLOW" ]] || { echo "Fichier $WORKFLOW absent." >&2; exit 1; }
[[ -f "$WORKFLOW_CI" ]] || { echo "Fichier $WORKFLOW_CI absent." >&2; exit 1; }
[[ -f "$FRONTEND_DOCKERFILE" ]] || { echo "Fichier $FRONTEND_DOCKERFILE absent." >&2; exit 1; }

if grep -Eq 'appleboy/ssh-action|RECETTE_HOST|RECETTE_USER|RECETTE_SSH_KEY' "$WORKFLOW"; then
  echo "Le workflow éphémère ne doit pas utiliser SSH." >&2
  exit 1
fi

grep -q 'docker compose -f docker-compose.recette.yml build' "$WORKFLOW"
grep -q 'docker compose -f docker-compose.recette.yml up -d --wait' "$WORKFLOW"
grep -q 'docker compose -f docker-compose.recette.yml down -v --remove-orphans' "$WORKFLOW"
grep -q 'http://localhost:3000/health' "$WORKFLOW"
grep -q 'http://localhost:8080/health' "$WORKFLOW"
grep -q "http://localhost:8080/accueil" "$WORKFLOW"
grep -q 'if: always()' "$WORKFLOW"

# Le healthcheck embarqué doit cibler explicitement IPv4 : `localhost` peut
# être résolu en IPv6 (`::1`) alors que nginx n'écoute que sur IPv4.
grep -q 'wget .*http://127\.0\.0\.1/health' "$FRONTEND_DOCKERFILE"
if grep -A3 '^HEALTHCHECK' "$FRONTEND_DOCKERFILE" | grep -q 'http://localhost'; then
  echo "Le healthcheck frontend ne doit pas utiliser localhost (résolution IPv6)." >&2
  exit 1
fi

# Contrat : chaque secret declare `secrets: <nom>: file: <chemin>` dans le compose
# doit etre ecrit sur disque par le workflow avant `docker compose up`.
declare -a SECRETS_MANQUANTS=()
while IFS= read -r chemin; do
  chemin_echappe="$(printf '%s' "$chemin" | sed 's/[.[\\*^$()+?{|]/\\&/g')"
  if ! grep -Eq "(>|>>)[[:space:]]*${chemin_echappe}([[:space:]]|$)" "$WORKFLOW"; then
    SECRETS_MANQUANTS+=("$chemin")
  fi
done < <(grep -oE '[[:space:]]file: [^[:space:]]+' "$COMPOSE" | sed 's/.*file: //; s#^./##')

if [[ ${#SECRETS_MANQUANTS[@]} -gt 0 ]]; then
  echo "Secrets declares dans le compose mais non crees par le workflow :" >&2
  printf '  - %s\n' "${SECRETS_MANQUANTS[@]}" >&2
  exit 1
fi


if grep -q 'api/v1/health' "$WORKFLOW"; then
  echo "Le smoke test ne doit pas utiliser la route inexistante /api/v1/health." >&2
  exit 1
fi

export POSTGRES_USER=takt
export POSTGRES_DB=takt_recette
export DATABASE_URL="postgresql://takt:test-password@postgres:5432/takt_recette"
export JWT_KEYS_DIRECTORY=/run/secrets/jwt
export JWT_ACTIVE_KEY_ID=active
export SMTP_PASSWORD=test-smtp-password

# ------------------------------------------------------------
# Contrat : chaque variable ${VAR:?...} requise dans le compose
# doit etre definie dans l'environnement avant docker compose up.
# ------------------------------------------------------------
declare -a VARS_REQUISES_MANQUANTES=()
while IFS= read -r var; do
  if [[ -z "${!var:-}" ]]; then
    VARS_REQUISES_MANQUANTES+=("$var")
  fi
done < <(grep -oE '\$\{[A-Za-z_][A-Za-z0-9_]*:[?][^}]*\}' "$COMPOSE" | sed 's/^\${\([A-Za-z_][A-Za-z0-9_]*\):.*/\1/' | sort -u)

if [[ ${#VARS_REQUISES_MANQUANTES[@]} -gt 0 ]]; then
  echo "Variables d'environnement requises par le compose mais non definies :" >&2
  printf '  - %s\n' "${VARS_REQUISES_MANQUANTS[@]}" >&2
  exit 1
fi

mkdir -p secrets/jwt
printf 'test-only-value\n' > secrets/postgres_password.txt
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out secrets/jwt/active.private.pem 2>/dev/null
openssl pkey -in secrets/jwt/active.private.pem -pubout -out secrets/jwt/active.public.pem 2>/dev/null
trap 'rm -rf secrets/jwt secrets/postgres_password.txt' EXIT

# La liste des services est interrogeee une seule fois, puis stockee en variable.
# Un tube direct vers `grep -q` ferait sortir grep des la premiere correspondance :
# le tube se fermerait et `docker compose` mourrait de SIGPIPE (code 255), ce qui
# interromprait le script via `set -e` / `pipefail` de maniere intermittente.
SERVICES_COMPOSE="$(docker compose -f "$COMPOSE" config --services)"
for service in postgres backend frontend; do
  grep -qx "$service" <<< "$SERVICES_COMPOSE"
done

# ------------------------------------------------------------
# Contrats des nouveaux livrables (TAKT-L11-04)
# ------------------------------------------------------------
# Images Docker taggees sha-${GITHUB_SHA} (backend, frontend, solver-worker)
grep -q 'takt/backend:sha-\${{ github.sha }}' "$WORKFLOW_CI"
grep -q 'takt/frontend:sha-\${{ github.sha }}' "$WORKFLOW_CI"
grep -q 'takt/solver-worker:sha-\${{ github.sha }}' "$WORKFLOW_CI"
# Image du worker CP-SAT buildee (pas d'acces DB, GG-10)
grep -q 'Build Solver Worker Docker Image' "$WORKFLOW_CI"
# Notification en cas d'echec (email SMTP + Slack webhook, conditionnels)
grep -q 'notify-on-failure' "$WORKFLOW_CI"
grep -q "Notifier en cas d'echec" "$WORKFLOW"

echo "Contrôle du déploiement de recette éphémère : OK"
