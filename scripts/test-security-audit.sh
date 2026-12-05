#!/usr/bin/env bash
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
# Preuve par l'echec des controles TE-SEC-01..06 et secrets
#
# Chaque controle doit :
#   - DETECTER (sortie 0) une violation injectee dans une fixture negative
#   - NE PAS DETECTER (sortie 1) sur une fixture conforme
#
# Si un controle ne detecte pas une violation -> controle vacant (regression).
# Si un controle detecte une violation sur une conforme -> faux positif.
#
# Zero dependance (bash pur). Lancement : bash scripts/test-security-audit.sh

set -uo pipefail

RACINE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$RACINE"

FIXTURES="$RACINE/scripts/tests/fixtures"

PASSES=0
FAILS=0

# $1 = description, $2 = code de sortie attendu (0=doit reussir/trouver, 1=doit echouer/ne pas trouver), $3+= commande
verifier() {
  local desc="$1"
  local attendu="$2"
  shift 2
  local code=0
  "$@" >/dev/null 2>&1 || code=$?
  if [ "$code" -eq "$attendu" ]; then
    echo "  OK: $desc"
    PASSES=$((PASSES + 1))
  else
    echo "  ECHEC: $desc (code obtenu $code, attendu $attendu)"
    FAILS=$((FAILS + 1))
  fi
}

echo "=== Preuve par l'echec : controles TE-SEC-01 a TE-SEC-06 et secrets ==="
echo ""

# ---------------------------------------------------------------------------
# TE-SEC-01 : aucun acces Prisma (import/instanciation) dans solver/
# ---------------------------------------------------------------------------
echo "-- TE-SEC-01 : acces Prisma dans solver --"
verifier "VIOLATION: 'from prisma import Prisma' detecte (solver_violation.py)" 0 \
  grep -rhIE --include='*.py' '(import\s+prisma|from\s+prisma|Prisma\()' "$FIXTURES/solver_violation.py"
verifier "CONFORME: aucun Prisma (solver_conforme.py)" 1 \
  grep -rhIE --include='*.py' '(import\s+prisma|from\s+prisma|Prisma\()' "$FIXTURES/solver_conforme.py"
echo ""

# ---------------------------------------------------------------------------
# TE-SEC-04 : DepartmentScopeGuard sur toutes les routes mutatives
# ---------------------------------------------------------------------------
echo "-- TE-SEC-04 : DepartmentScopeGuard sur @Post/@Put/@Patch/@Delete --"
verifier "VIOLATION: @Post sans DepartmentScopeGuard detecte (route_violation.ts)" 0 \
  bash -c "grep -lE '@Post|@Put|@Patch|@Delete' \"$FIXTURES/route_violation.ts\" && grep -Lq 'DepartmentScopeGuard' \"$FIXTURES/route_violation.ts\""
verifier "CONFORME: DepartmentScopeGuard present sur route mutative (route_conforme.ts)" 0 \
  grep -q 'DepartmentScopeGuard' "$FIXTURES/route_conforme.ts"
echo ""

# ---------------------------------------------------------------------------
# TE-SEC-05 : aucune mutation directe sur JournalAudit
# ---------------------------------------------------------------------------
echo "-- TE-SEC-05 : mutation directe sur JournalAudit --"
verifier "VIOLATION: .update/.delete/deleteMany/updateMany detecte (audit_violation.ts)" 0 \
  grep -E '\.update|\.delete|deleteMany|updateMany' "$FIXTURES/audit_violation.ts"
verifier "CONFORME: aucune mutation (audit_conforme.ts)" 1 \
  grep -E '\.update|\.delete|deleteMany|updateMany' "$FIXTURES/audit_conforme.ts"
echo ""

# ---------------------------------------------------------------------------
# TE-SEC-06 : module d'export asynchrone avec controle d'accès (ExportsController)
# ---------------------------------------------------------------------------
echo "-- TE-SEC-06 : module export asynchrone (ExportsController) --"
verifier "VIOLATION: pas d'ExportsController/async (exports_violation.ts)" 1 \
  grep -rIlE 'ExportsController|export.*async' "$FIXTURES/exports_violation.ts"
verifier "CONFORME: ExportsController+async detects (exports_conforme.ts)" 0 \
  grep -rIlE 'ExportsController|export.*async' "$FIXTURES/exports_conforme.ts"
echo ""

# ---------------------------------------------------------------------------
# Secrets : cle factice en clair
# ---------------------------------------------------------------------------
echo "-- Secrets : cle factice en clair --"
verifier "VIOLATION: TAKT_L12_... detecte (secret_violation.txt)" 0 \
  grep -E 'TAKT_L12_[0-9A-Z]{20,}' "$FIXTURES/secret_violation.txt"
verifier "CONFORME: aucun TAKT_L12_... (secret_conforme.txt)" 1 \
  grep -E 'TAKT_L12_[0-9A-Z]{20,}' "$FIXTURES/secret_conforme.txt"
echo ""

# ---------------------------------------------------------------------------
# Non-regression SIGPIPE (TAKT-L14-16) : les controles de securite ne doivent
# pas conclure "aucune violation" lorsque la sortie du grep depasse le buffer
# du tube (64 Ko). Un tube vers `grep -q` faisait mourir le grep precedent de
# SIGPIPE et `pipefail` renverrait alors un statut non nul.
# ---------------------------------------------------------------------------
echo "-- SIGPIPE : detection preservee au-dela du buffer du tube --"
SIGPIPE_DIR="$(mktemp -d)"
trap 'rm -rf "$SIGPIPE_DIR"' EXIT
# 5000 fichiers => sortie bien superieure au buffer du tube de 64 Ko.
for i in $(seq 1 5000); do
  printf 'const createHash = 1;\n' > "$SIGPIPE_DIR/f$i.ts"
done
# Repertoire conforme : aucun hash, meme volume de fichiers.
mkdir -p "$SIGPIPE_DIR/conforme"
for i in $(seq 1 5000); do
  printf 'const argon2id = 1;\n' > "$SIGPIPE_DIR/conforme/f$i.ts"
done
verifier "VIOLATION: createHash detecte malgre une sortie > 64 Ko" 0 \
  bash -c "set -euo pipefail; T=\"\$(grep -rIlE 'md5|sha1|sha256|sha512|createHash' '$SIGPIPE_DIR/' 2>/dev/null | grep -v node_modules | grep -v '.spec.ts' || true)\"; [ -n \"\$T\" ]"
verifier "CONFORME: aucune violation sur un repertoire sans hash" 0 \
  bash -c "set -euo pipefail; T=\"\$(grep -rIlE 'md5|sha1|sha256|sha512|createHash' '$SIGPIPE_DIR/conforme/' 2>/dev/null | grep -v node_modules | grep -v '.spec.ts' || true)\"; [ -z \"\$T\" ]"
echo ""

echo "========================================"
echo "RESULTAT : $PASSES reussi(s), $FAILS echec(s)"
if [ "$FAILS" -gt 0 ]; then
  echo "ECHEC GLOBAL : des controles sont vacants ou produisent des faux positifs."
  exit 1
else
  echo "SUCCES : tous les controles detectent les violations et ne produisent pas de faux positifs."
  exit 0
fi