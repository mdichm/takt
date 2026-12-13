#!/usr/bin/env bash
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
#
# Initialise les secrets de la démonstration TAKT de façon idempotente.
# Aucun secret existant n'est jamais remplacé et aucune valeur n'est affichée.
set -euo pipefail
umask 077

DOSSIER_SECRETS="${1:-./secrets}"
DOSSIER_JWT="${DOSSIER_SECRETS}/jwt"

mkdir -p "$DOSSIER_JWT"
chmod 700 "$DOSSIER_SECRETS" "$DOSSIER_JWT"

creer_hex() {
  local taille="$1"
  local destination="$2"
  if [[ ! -f "$destination" ]]; then
    printf '%s' "$(openssl rand -hex "$taille")" > "$destination"
  fi
}

# Mot de passe PostgreSQL et URL associée.
creer_hex 32 "${DOSSIER_SECRETS}/postgres_password.txt"
if [[ ! -f "${DOSSIER_SECRETS}/database_url.txt" ]]; then
  mot_de_passe="$(cat "${DOSSIER_SECRETS}/postgres_password.txt")"
  printf '%s' "postgresql://takt:${mot_de_passe}@postgres:5432/takt" \
    > "${DOSSIER_SECRETS}/database_url.txt"
fi

creer_hex 32 "${DOSSIER_SECRETS}/smtp_password.txt"
creer_hex 16 "${DOSSIER_SECRETS}/seed_demo_password.txt"

# Paire RSA RS256. Une clé privée existante est conservée ; la publique est
# dérivée si elle manque. Une clé publique orpheline est refusée.
cle_privee="${DOSSIER_JWT}/active.private.pem"
cle_publique="${DOSSIER_JWT}/active.public.pem"
if [[ ! -f "$cle_privee" ]]; then
  if [[ -f "$cle_publique" ]]; then
    echo "Clé JWT publique orpheline : refus de la remplacer implicitement." >&2
    exit 1
  fi
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 \
    -out "$cle_privee" 2>/dev/null
fi
if [[ ! -f "$cle_publique" ]]; then
  openssl pkey -in "$cle_privee" -pubout -out "$cle_publique" 2>/dev/null
fi

find "$DOSSIER_SECRETS" -type f -exec chmod 600 {} +
find "$DOSSIER_SECRETS" -type d -exec chmod 700 {} +

echo "Secrets de démonstration initialisés dans ${DOSSIER_SECRETS} (valeurs non affichées)."
