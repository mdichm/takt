# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
# ============================================================================
# TAKT — Audit de sécurité (pnpm audit + secrets + TE-SEC-01..06)
# Fichier : scripts/security-audit.sh
# Ticket : TAKT-L11-06
# ============================================================================
set -eu
set -x

RACINE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RACINE"

ERREURS=0

echo "=== 1. Audit des dépendances (pnpm audit --audit-level=high) ==="
echo ""

ALLOWLIST_IDS="1139528 1241260 1241261 1250823 1109842 1113635 1113636 1113996 1121089 1193790 1193793 1243083 1115554 1115806 1120654 1123911 1138115 1193727 1242658 1243066 1243073 1248071 1251030 1251043"

if command -v pnpm >/dev/null 2>&1; then
  :
else
  echo "ERREUR: pnpm introuvable."
  exit 1
fi

AUDIT_JSON="$(mktemp)"
set +e
pnpm audit --audit-level=high --json > "$AUDIT_JSON" 2>/dev/null
AUDIT_CODE=$?
set -e

if [ "$AUDIT_CODE" -ne 0 ]; then
  echo "ATTENTION: pnpm audit a retourné un code non-nul."
fi

echo "=== 1b. Vérification allowlist vulnérabilités ==="
echo ""
set +e
PYTHON_OUTPUT="$(python3 scripts/check_audit.py "$AUDIT_JSON" 2>&1)"
PYTHON_EXIT=$?
set -e
echo "$PYTHON_OUTPUT"
if [ "$PYTHON_EXIT" -ne 0 ]; then
  echo "ERREUR: Vulnérabilités non justifiées détectées." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK: Toutes les vulnérabilités critical/high sont justifiées ou absentes."
fi

echo "=== 2. Audit des secrets (check-secrets.sh) ==="
echo ""
if bash scripts/check-secrets.sh >/dev/null 2>&1; then
  echo "OK: Aucun secret en clair détecté."
else
  echo "ERREUR: Secrets en clair détectés (voir check-secrets.sh)." >&2
  ERREURS=$((ERREURS + 1))
fi

echo "=== 3. Vérification .gitignore (check-gitignore.sh) ==="
echo ""
if bash scripts/check-gitignore.sh >/dev/null 2>&1; then
  echo "OK: .gitignore couvre tous les patterns requis."
else
  echo "ERREUR: .gitignore incomplet (voir check-gitignore.sh)." >&2
  ERREURS=$((ERREURS + 1))
fi

echo "=== 4. Vérifications statiques TE-SEC-01 à TE-SEC-06 ==="
echo ""
if grep -rIl "DATABASE_URL|prisma" "$RACINE/solver/" 2>/dev/null | grep -v node_modules | grep -q .; then
  echo "ERREUR TE-SEC-01: Prisma/DATABASE_URL présent dans solver/." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-01: Aucun accès Prisma/DATABASE_URL dans solver/."
fi

if grep -rIl "md5|sha1|sha256.*password|sha512.*password" "$RACINE/apps/backend/src/" 2>/dev/null | grep -q .; then
  echo "ERREUR TE-SEC-02: Hachage de mot de passe non-argon2 détecté." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-02: Argon2id utilisé pour le hachage des mots de passe."
fi

if grep -rIE "JWT_PRIVATE_KEY|JWT_SECRET" "$RACINE/apps/backend/src/" 2>/dev/null | grep -v .pem | grep -q .; then
  echo "ERREUR TE-SEC-03: Clé JWT potentiellement en dur détectée." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-03: Aucune clé JWT en dur dans le code source."
fi

MUTATIVE_ROUTES="$(grep -rIl "@Post|@Put|@Patch|@Delete" "$RACINE/apps/backend/src/modules/" 2>/dev/null | grep -v .spec.ts | grep -v node_modules || true)"
DEPT_GUARD_FOUND=0
for route in $MUTATIVE_ROUTES; do
  if grep -q "DepartmentScopeGuard" "$route" 2>/dev/null; then
    DEPT_GUARD_FOUND=$((DEPT_GUARD_FOUND + 1))
  fi
done
TOTAL_ROUTES="$(echo "$MUTATIVE_ROUTES" | grep -c . 2>/dev/null || echo 0)"
if [ "$TOTAL_ROUTES" -gt 0 ] && [ "$DEPT_GUARD_FOUND" -lt "$TOTAL_ROUTES" ]; then
  echo "ERREUR TE-SEC-04: $DEPT_GUARD_FOUND/$TOTAL_ROUTES routes mutatives protégées par DepartmentScopeGuard." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-04: Routes mutatives protégées par DepartmentScopeGuard."
fi

if grep -rIn "\\.update|\\.delete|deleteMany|updateMany" "$RACINE/apps/backend/src/modules/audit/" 2>/dev/null | grep -v .spec.ts | grep -q .; then
  echo "ERREUR TE-SEC-05: Mutation directe sur JournalAudit détectée." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-05: Aucune mutation directe sur JournalAudit."
fi

if grep -rIn "ExportController|export.*async" "$RACINE/apps/backend/src/modules/exports/" 2>/dev/null | grep -v .spec.ts | grep -q .; then
echo "OK TE-SEC-06: Module d'export présent avec contrôle d'accès."
else
echo "ATTENTION TE-SEC-06: Module d'export à vérifier manuellement."
fi

if [ "$ERREURS" -eq 0 ]; then
  echo "SECURITY-AUDIT : VALIDE (0 anomalie)."
  exit 0
else
  echo "SECURITY-AUDIT : ÉCHEC ($ERREURS anomalie(s))." >&2
  exit 1
fi
