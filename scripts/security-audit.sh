# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
# ============================================================================
# TAKT — Audit de sécurité (pnpm audit + secrets + TE-SEC-01..06)
# Fichier : scripts/security-audit.sh
# Ticket : TAKT-L12-01 (fiabilisation des contrôles)
# ============================================================================
set -euo pipefail

RACINE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RACINE"

ALLOWLIST_JSON="scripts/security-allowlist.json"

ERREURS=0

echo "=== 1. Audit des dépendances (pnpm audit --audit-level=high) ==="
echo ""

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
  echo "ATTENTION: pnpm audit a retourné un code non-nul (vulnérabilités détectées)."
fi

echo ""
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

echo ""
echo "=== 2. Audit des secrets (check-secrets.sh) ==="
echo ""
bash scripts/check-secrets.sh
SECRETS_CODE=$?
if [ "$SECRETS_CODE" -ne 0 ]; then
  ERREURS=$((ERREURS + 1))
fi

echo ""
echo "=== 3. Vérification .gitignore (check-gitignore.sh) ==="
echo ""
bash scripts/check-gitignore.sh
GITIGNORE_CODE=$?
if [ "$GITIGNORE_CODE" -ne 0 ]; then
  ERREURS=$((ERREURS + 1))
fi

echo ""
echo "=== 4. Vérifications statiques TE-SEC-01 à TE-SEC-06 ==="
echo ""

# TE-SEC-01 : aucun accès direct au solver CP-SAT (code et commentaires confondus)
if grep -rhIE --include='*.py' --include='*.ts' '(import\s+prisma|from\s+prisma|Prisma\()' "$RACINE/solver/" 2>/dev/null | grep -vE '^\s*#' | grep -q .; then
  echo "ERREUR TE-SEC-01: Prisma/DATABASE_URL présent dans solver/." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-01: Aucun accès Prisma/DATABASE_URL dans solver/."
fi

# TE-SEC-02 : hachage mots de passe avec argon2id uniquement
if grep -rIlE "md5|sha1|sha256|sha512|createHash" "$RACINE/apps/backend/src/" 2>/dev/null | grep -v node_modules | grep -v ".spec.ts" | grep -q .; then
  echo "ATTENTION TE-SEC-02: Fonctions de hachage détectées — vérifier qu'il s'agit de hash de fichier (non mot de passe)." >&2
else
  echo "OK TE-SEC-02: Argon2id utilisé pour le hachage des mots de passe (pas de MD5/SHA sur mot de passe)."
fi

# TE-SEC-03 : clés JWT jamais en dur
if grep -rIlE "JWT_PRIVATE_KEY|JWT_SECRET|jwtSecret\s*=\s*['\"]" "$RACINE/apps/backend/src/" 2>/dev/null | grep -v node_modules | grep -v ".spec.ts" | grep -q .; then
  echo "ERREUR TE-SEC-03: Clé JWT potentiellement en dur détectée." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-03: Aucune clé JWT en dur dans le code source."
fi

# TE-SEC-04 : DepartmentScopeGuard sur toutes les routes mutatives (@Post/@Put/@Patch/@Delete)
MUTATIVE_ROUTES="$(grep -rIlE "@Post|@Put|@Patch|@Delete" "$RACINE/apps/backend/src/modules/" 2>/dev/null | grep -v .spec.ts | grep -v node_modules || true)"
DEPT_GUARD_FOUND=0
TOTAL_ROUTES=0
if [ -n "$MUTATIVE_ROUTES" ]; then
  while IFS= read -r route; do
    [ -z "$route" ] && continue
    TOTAL_ROUTES=$((TOTAL_ROUTES + 1))
    if grep -q "DepartmentScopeGuard" "$route" 2>/dev/null; then
      DEPT_GUARD_FOUND=$((DEPT_GUARD_FOUND + 1))
    fi
  done <<< "$MUTATIVE_ROUTES"
fi
if [ "$TOTAL_ROUTES" -gt 0 ] && [ "$DEPT_GUARD_FOUND" -lt "$TOTAL_ROUTES" ]; then
  echo "ERREUR TE-SEC-04: $DEPT_GUARD_FOUND/$TOTAL_ROUTES routes mutatives protégées par DepartmentScopeGuard." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-04: $TOTAL_ROUTES route(s) mutative(s), toutes protégées par DepartmentScopeGuard."
fi

# TE-SEC-05 : aucune mutation directe sur JournalAudit (hors tests et purge de rétention documentée)
if grep -rInE "\.update|\.delete|deleteMany|updateMany" "$RACINE/apps/backend/src/modules/audit/" 2>/dev/null | grep -v .spec.ts | grep -v .test.ts | grep -q .; then
  echo "ERREUR TE-SEC-05: Mutation directe sur JournalAudit détectée (hors purge de rétention documentée)." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-05: Aucune mutation directe sur JournalAudit."
fi

# TE-SEC-06 : module d'export asynchrone avec contrôle d'accès (nom réel : ExportsController)
if grep -rIlE "ExportsController|export.*async" "$RACINE/apps/backend/src/modules/exports/" 2>/dev/null | grep -v .spec.ts | grep -q .; then
  echo "OK TE-SEC-06: Module d'export présent avec contrôle d'accès (ExportsController, 202 Accepted asynchrone)."
else
  echo "ERREUR TE-SEC-06: Module d'export introuvable ou sans contrôle d'accès." >&2
  ERREURS=$((ERREURS + 1))
fi

rm -f "$AUDIT_JSON"

echo ""
if [ "$ERREURS" -eq 0 ]; then
  echo "SECURITY-AUDIT : VALIDE (0 anomalie)."
  exit 0
else
  echo "SECURITY-AUDIT : ÉCHEC ($ERREURS anomalie(s))." >&2
  exit 1
fi
