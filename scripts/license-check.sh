#!/usr/bin/env bash
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
# ============================================================================
# TAKT — Vérification des en-têtes de licence AGPL (SPDX)
# Fichier : scripts/license-check.sh
# Ticket : TAKT-L11-06
#
# Vérifie que chaque fichier source suivi par Git porte l'en-tête
#   Copyright (C) 2026 TAKT
#   SPDX-License-Identifier: AGPL-3.0-only
# dans ses premières lignes (tolérant au shebang pour .sh/.py).
#
# Usage : ./scripts/license-check.sh
# ============================================================================
set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RACINE"

MAX_LINES=8
ERREURS=0

# Extensions vérifiées et leur marqueur de commentaire
# GG-01 : en-tête AGPL sur chaque nouveau fichier source
declare -A EXT_COMMENT
EXT_COMMENT[ts]="//"
EXT_COMMENT[tsx]="//"
EXT_COMMENT[js]="//"
EXT_COMMENT[mjs]="//"
EXT_COMMENT[cjs]="//"
EXT_COMMENT[py]="#"
EXT_COMMENT[sh]="#"
EXT_COMMENT[prisma]="//"
EXT_COMMENT[css]="/*"

# Répertoires exclus (générés, verrous, config non source, secrets)
EXCLUDE_DIRS=(dist node_modules .git packages/db/src/generated coverage .turbo playwright-report test-results secrets)

echo "=== Audit des en-têtes de licence AGPL (SPDX) ==="
echo ""

while IFS= read -r fichier; do
  ext="${fichier##*.}"
  comment="${EXT_COMMENT[$ext]:-}"
  [[ -z "$comment" ]] && continue

  # Exclusion par répertoire
  skip=0
  for d in "${EXCLUDE_DIRS[@]}"; do
    if [[ "$fichier" == "$d/"* || "$fichier" == */"$d"/* ]]; then
      skip=1
      break
    fi
  done
  [[ $skip -eq 1 ]] && continue

  # Lire les MAX_LINES premières lignes
  mapfile -t lignes < <(head -n "$MAX_LINES" "$fichier" 2>/dev/null || true)

  start=0
  if [[ "$ext" == "sh" || "$ext" == "py" ]]; then
    if [[ ${#lignes[@]} -gt 0 && "${lignes[0]:0:2}" == "#!" ]]; then
      start=1
    fi
  fi

  trouve=0
  for ((i=start; i<${#lignes[@]}; i++)); do
    if [[ "${lignes[$i]}" == *"SPDX-License-Identifier: AGPL-3.0-only"* ]]; then
      trouve=1
      break
    fi
  done

  if [[ $trouve -eq 0 ]]; then
    echo "MANQUANT: $fichier"
    ERREURS=$((ERREURS + 1))
  fi
done < <(git ls-files -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.cjs' '*.py' '*.sh' '*.prisma' '*.css')

echo ""
if [[ $ERREURS -eq 0 ]]; then
  echo "LICENSE-CHECK : VALIDE (0 fichier sans en-tête AGPL)."
  exit 0
else
  echo "LICENSE-CHECK : ECHEC ($ERREURS fichier(s) sans en-tête AGPL)." >&2
  exit 1
fi
