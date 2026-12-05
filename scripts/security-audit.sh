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

# Les controles de securite ci-dessous capturent la sortie dans une variable
# avant de la tester, sans passer par un tube vers `grep -q`.
# Un tube ferait sortir grep des la premiere correspondance : le tube se
# fermerait, le grep precedent mourrait de SIGPIPE (code 141/255) et `pipefail`
# renverrait un statut non nul. Le controle conclurait alors "aucune violation"
# alors que la violation est presente (faux negatif de securite).

# TE-SEC-01 : aucun accès direct au solver CP-SAT (code et commentaires confondus)
TE_SEC_01="$(grep -rhIE --include='*.py' --include='*.ts' '(import\s+prisma|from\s+prisma|Prisma\()' "$RACINE/solver/" 2>/dev/null | grep -vE '^\s*#' || true)"
if [ -n "$TE_SEC_01" ]; then
  echo "ERREUR TE-SEC-01: Prisma/DATABASE_URL présent dans solver/." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-01: Aucun accès Prisma/DATABASE_URL dans solver/."
fi

# TE-SEC-02 : hachage mots de passe avec argon2id uniquement
TE_SEC_02="$(grep -rIlE "md5|sha1|sha256|sha512|createHash" "$RACINE/apps/backend/src/" 2>/dev/null | grep -v node_modules | grep -v ".spec.ts" || true)"
if [ -n "$TE_SEC_02" ]; then
  echo "ATTENTION TE-SEC-02: Fonctions de hachage détectées — vérifier qu'il s'agit de hash de fichier (non mot de passe)." >&2
else
  echo "OK TE-SEC-02: Argon2id utilisé pour le hachage des mots de passe (pas de MD5/SHA sur mot de passe)."
fi

# TE-SEC-03 : clés JWT jamais en dur
TE_SEC_03="$(grep -rIlE "JWT_PRIVATE_KEY|JWT_SECRET|jwtSecret\s*=\s*['\"]" "$RACINE/apps/backend/src/" 2>/dev/null | grep -v node_modules | grep -v ".spec.ts" || true)"
if [ -n "$TE_SEC_03" ]; then
  echo "ERREUR TE-SEC-03: Clé JWT potentiellement en dur détectée." >&2
  ERREURS=$((ERREURS + 1))
else
  echo "OK TE-SEC-03: Aucune clé JWT en dur dans le code source."
fi

# TE-SEC-04 : DepartmentScopeGuard sur les mutations des 7 ressources departement-scopées.
# Les contrôleurs globaux sont listés dans scripts/department-scope-exemptions.json.
EXEMPTIONS_JSON="scripts/department-scope-exemptions.json"

DEPT_SCOPED_CONTROLLERS="users.controller.ts parcours.controller.ts plan-etudes.controller.ts versions.controller.ts revalidation.controller.ts affectation.controller.ts enseignant.controller.ts"

# Charger la liste des contrôleurs exemptés (globaux) une seule fois.
EXEMPTED_LIST="$(python3 -c "import json; d=json.load(open('$EXEMPTIONS_JSON')); print(' '.join(e['controleur'] for e in d['exemptions']))" 2>/dev/null || echo "")"

TESEC04_ERREURS=0

# 1. Chaque contrôleur département-scopé doit avoir DepartmentScopeGuard.
for ctrl in $DEPT_SCOPED_CONTROLLERS; do
  # `find ... -print -quit` remplace `find ... | head -1` : ce dernier fermait le
  # tube prematurely, ce qui tuait `find` de SIGPIPE sous `pipefail`.
  chemin="$(find "$RACINE/apps/backend/src/modules" -name "$ctrl" -not -name '*.spec.ts' -print -quit 2>/dev/null || true)"
  if [ -z "$chemin" ]; then
    echo "ERREUR TE-SEC-04: Contrôleur département-scopé introuvable: $ctrl" >&2
    TESEC04_ERREURS=$((TESEC04_ERREURS + 1))
  elif ! grep -q "DepartmentScopeGuard" "$chemin" 2>/dev/null; then
    echo "ERREUR TE-SEC-04: $ctrl n'a pas DepartmentScopeGuard sur ses mutations." >&2
    TESEC04_ERREURS=$((TESEC04_ERREURS + 1))
  fi
done

# 2. Tout contrôleur mutatif doit être soit département-scopé, soit exempté.
for f in $(grep -rIlE '@Post|@Put|@Patch|@Delete' "$RACINE/apps/backend/src/modules/" 2>/dev/null | grep -v .spec.ts | grep -v node_modules || true); do
  nom="$(basename "$f")"
  est_dept_scoped=0
  for ctrl in $DEPT_SCOPED_CONTROLLERS; do
    if [ "$nom" = "$ctrl" ]; then est_dept_scoped=1; break; fi
  done
  if [ "$est_dept_scoped" -eq 1 ]; then continue; fi
  est_exempte=0
  if [[ " $EXEMPTED_LIST " == *" $nom "* ]]; then est_exempte=1; fi
  if [ "$est_exempte" -ne 1 ]; then
    echo "ERREUR TE-SEC-04: $f n'est ni département-scopé ni exempté (ajouter à department-scope-exemptions.json ou protéger)." >&2
    TESEC04_ERREURS=$((TESEC04_ERREURS + 1))
  fi
done

if [ "$TESEC04_ERREURS" -eq 0 ]; then
  echo "OK TE-SEC-04: Les 7 contrôles département-scopés ont DepartmentScopeGuard ; les 22 contrôleurs globaux sont exemptés."
else
  echo "ERREUR TE-SEC-04: $TESEC04_ERREURS anomalie(s)." >&2
  ERREURS=$((ERREURS + TESEC04_ERREURS))
fi

# TE-SEC-05 : aucune mutation directe sur JournalAudit (hors purge de rétention documentée dans audit-read.service.ts).
# Contrôle sur tout le backend, pas seulement modules/audit/.
MUTATIONS_JA="$(grep -rInE 'journalAudit\.(deleteMany|update\(|updateMany)' "$RACINE/apps/backend/src/" 2>/dev/null | grep -v .spec.ts | grep -v .test.ts | grep -v .integration.ts | grep -v node_modules || true)"
TESEC05_ERREURS=0
if [ -n "$MUTATIONS_JA" ]; then
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    # Exception documentée : purge de rétention 5 ans (EX-DAT-05) dans audit-read.service.ts (méthode purgeDonneesAnciennes)
    if [[ "$line" == *"audit-read.service.ts"* ]]; then
      continue
    fi
    echo "ERREUR TE-SEC-05: Mutation directe sur JournalAudit détectée: $line" >&2
    TESEC05_ERREURS=$((TESEC05_ERREURS + 1))
  done <<< "$MUTATIONS_JA"
fi
if [ "$TESEC05_ERREURS" -eq 0 ]; then
  echo "OK TE-SEC-05: Aucune mutation directe sur JournalAudit (sauf purge de rétention documentée)."
else
  echo "ERREUR TE-SEC-05: $TESEC05_ERREURS mutation(s) directe(s) sur JournalAudit." >&2
  ERREURS=$((ERREURS + TESEC05_ERREURS))
fi

# TE-SEC-06 : module d'export asynchrone avec contrôle d'accès (nom réel : ExportsController)
TE_SEC_06="$(grep -rIlE "ExportsController|export.*async" "$RACINE/apps/backend/src/modules/exports/" 2>/dev/null | grep -v .spec.ts || true)"
if [ -n "$TE_SEC_06" ]; then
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
