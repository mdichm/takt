#!/usr/bin/env bash
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
#
# scripts/recette-metier.sh
#
# Monte l'environnement de recette éphémère (docker-compose.recette.yml),
# injecte les secrets temporaires, exécute le seed idempotent et expose
# les 4 comptes de démonstration pour la recette métier TAKT-L11-05.
#
# Usage : ./scripts/recette-metier.sh [down]
#   sans argument : démarre la stack + seed + affiche les comptes
#   down : arrête et détruit la stack (nettoyage)
#
# Secrets : jamais en dur, fichiers uniquement dans secrets/ (gitignoré).

set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RACINE"

COMPOSE_FILE="docker-compose.recette.yml"
ENV_FILE=".env.recette"
SECRETS_DIR="secrets"
JWT_DIR="${SECRETS_DIR}/jwt"
MODE=${1:-}

# -----------------------------------------------------------------------------
# 0. Prérequis
# -----------------------------------------------------------------------------
command -v docker >/dev/null 2>&1 || { echo "ERREUR : docker introuvable" >&2; exit 1; }
command -v docker compose >/dev/null 2>&1 || { echo "ERREUR : docker compose introuvable" >&2; exit 1; }
command -v openssl >/dev/null 2>&1 || { echo "ERREUR : openssl introuvable" >&2; exit 1; }

# -----------------------------------------------------------------------------
# 1. Nettoyage optionnel
# -----------------------------------------------------------------------------
if [ "${MODE}" = "down" ]; then
  echo "==> Arrêt et destruction de la stack recette"
  docker compose -f "${COMPOSE_FILE}" down -v --remove-orphans || true
  rm -rf "${SECRETS_DIR}" "${ENV_FILE}"
  echo "==> Nettoyage terminé"
  exit 0
fi

# -----------------------------------------------------------------------------
# 2. Génération des secrets temporaires (jamais commités)
# -----------------------------------------------------------------------------
echo "==> Génération des secrets temporaires (dossier ${SECRETS_DIR}/)"
umask 077
mkdir -p "${SECRETS_DIR}" "${JWT_DIR}"

POSTGRES_USER="takt"
POSTGRES_PASSWORD="$(openssl rand -hex 32)"
SMTP_PASSWORD="$(openssl rand -hex 32)"
SEED_DEMO_PASSWORD="$(openssl rand -hex 16)"
DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/takt_recette"

printf '%s' "${POSTGRES_PASSWORD}" > "${SECRETS_DIR}/postgres_password.txt"
printf '%s' "${SMTP_PASSWORD}" > "${SECRETS_DIR}/smtp_password.txt"
printf '%s' "${DATABASE_URL}" > "${SECRETS_DIR}/database_url.txt"
printf '%s' "${SEED_DEMO_PASSWORD}" > "${SECRETS_DIR}/seed_demo_password.txt"

# Paire de clés RSA pour la signature JWT (active)
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 \
  -out "${JWT_DIR}/active.private.pem" 2>/dev/null
openssl pkey -in "${JWT_DIR}/active.private.pem" -pubout \
  -out "${JWT_DIR}/active.public.pem" 2>/dev/null

# Fichier d'environnement pour le compose (POSTGRES_USER est requis par le compose)
cat > "${ENV_FILE}" <<EOF
POSTGRES_USER=${POSTGRES_USER}
POSTGRES_DB=takt_recette
JWT_ACTIVE_KEY_ID=active
JWT_PREVIOUS_KEY_IDS=
JWT_ISSUER=takt-recette
JWT_AUDIENCE=takt-api
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=7d
EOF

echo "   secrets écrits (postgres_password, smtp_password, database_url, clés JWT)"
echo "   mot de passe démo (seed) : ${SEED_DEMO_PASSWORD}"

# -----------------------------------------------------------------------------
# 3. Démarrage de la stack recette (attente des healthchecks)
# -----------------------------------------------------------------------------
echo "==> Démarrage de la stack recette (${COMPOSE_FILE}) — rebuild forcé pour prendre le code à jour"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d --wait --wait-timeout 240 --build --force-recreate

echo "==> État des services :"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" ps

# Vérification des healthchecks
echo "==> Vérification des endpoints de santé"
for attempt in $(seq 1 20); do
  if curl --fail --silent --show-error http://localhost:3000/health >/dev/null 2>&1 \
     && curl --fail --silent --show-error http://localhost:8080/health >/dev/null 2>&1; then
    echo "   backend (3000) et frontend (8080) prêts"
    break
  fi
  if [ "${attempt}" -eq 20 ]; then
    echo "ERREUR : services non prêts après 100s" >&2
    docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" logs --tail=30
    exit 1
  fi
  sleep 5
done

# -----------------------------------------------------------------------------
# 4. Génération du Prisma Client (requis dans l'image runner) + seed idempotent
# -----------------------------------------------------------------------------
echo "==> Génération du Prisma Client dans le conteneur backend"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T \
  -e DATABASE_URL="${DATABASE_URL}" \
  backend sh -c "cd /app/packages/db && ./node_modules/.bin/prisma generate"

echo "==> Exécution du seed de référence (idempotent, upsert)"
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T \
  -e NODE_ENV=development \
  -e DATABASE_URL="${DATABASE_URL}" \
  -e SEED_DEMO_PASSWORD="${SEED_DEMO_PASSWORD}" \
  backend sh -c "cd /app/packages/db && ./node_modules/.bin/tsx prisma/seed.ts"

# -----------------------------------------------------------------------------
# 5. Non-régression : proxy API nginx (frontend :8080 -> backend)
#    Un proxy_pass par variable sans directive `resolver` répond 502 Bad Gateway
#    sur toutes les requêtes /api/* : ce contrôle garantit que la connexion
#    depuis le navigateur aboutit réellement (TAKT-L14-11).
# -----------------------------------------------------------------------------
echo "==> Vérification du proxy API nginx (connexion via le frontend :8080)"
if curl --fail --silent --show-error --max-time 15 \
  -X POST http://localhost:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"gest@takt.internal\",\"motDePasse\":\"${SEED_DEMO_PASSWORD}\"}" \
  >/dev/null; then
  echo "   proxy API OK : connexion gest@takt.internal via :8080 réussie"
else
  echo "ERREUR : connexion impossible via le proxy nginx (POST :8080/api/v1/auth/login)" >&2
  docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" logs --tail=30 frontend >&2 || true
  exit 1
fi

echo ""
echo "============================================================"
echo "  ENVIRONNEMENT DE RECETTE PRÊT"
echo "============================================================"
echo "  Backend API      : http://localhost:3000/api/v1"
echo "  Frontend         : http://localhost:8080"
echo "  Comptes (demo)   : admin / gest / rdep / dir  @takt.internal"
echo "  Mot de passe     : ${SEED_DEMO_PASSWORD}"
echo "============================================================"
echo ""
echo "  Pour arrêter : ./scripts/recette-metier.sh down"
echo ""
