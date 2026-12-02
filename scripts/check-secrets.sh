# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
# ============================================================================
# TAKT — Audit des secrets : absence de valeur en clair dans l'arbre Git
# Fichier : scripts/check-secrets.sh
# Ticket : TAKT-L11-03
#
# Verifie qu'aucun secret sensible n'est present en clair dans les fichiers
# suivis par Git, ni dans l'historique (git log -p).
#
# Usage : ./scripts/check-secrets.sh
# ============================================================================
set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RACINE"

# Patterns de secrets connus qui ne doivent JAMAIS apparaitre en clair dans le repo.
PATTERNS=(
    'ghp_[A-Za-z0-9]{36,}'          # GitHub personal access token
    'AKIA[0-9A-Z]{16}'              # AWS access key id
    'sk_live_[A-Za-z0-9]{24,}'      # Stripe live secret key
    'sk_test_[A-Za-z0-9]{24,}'      # Stripe test secret key
    '-----BEGIN [A-Z ]*PRIVATE KEY-----'  # Clé privée PEM (ne doit pas etre commitee en clair)
)

ERREURS=0

echo "=== 1. Verification que .env.prod (clair) n'est pas suivi par Git ==="
if git ls-files --error-unmatch .env.prod >/dev/null 2>&1; then
    echo "ERREUR: .env.prod (clair) est suivi par Git — il doit rester ignore."
    ERREURS=$((ERREURS + 1))
else
    echo "OK: .env.prod n'est pas suivi par Git."
fi

echo ""
echo "=== 2. Verification que .env.prod.enc est suivi (chiffre) ==="
if git ls-files --error-unmatch .env.prod.enc >/dev/null 2>&1; then
    echo "OK: .env.prod.enc est suivi par Git (chiffre au repos)."
else
    echo "ERREUR: .env.prod.enc n'est pas suivi par Git."
    ERREURS=$((ERREURS + 1))
fi

echo ""
echo "=== 3. Recherche de secrets en clair dans les fichies suivis ==="
for pattern in "${PATTERNS[@]}"; do
    if git grep -I -E "$pattern" -- ':(exclude)*.enc' >/dev/null 2>&1; then
        echo "ERREUR: pattern '$pattern' trouve en clair dans l'arbre suivi."
        git grep -I -n -E "$pattern" -- ':(exclude)*.enc' || true
        ERREURS=$((ERREURS + 1))
    else
        echo "OK: aucun '$pattern' en clair."
    fi
done

echo ""
echo "=== 4. Verification de l'historique Git (git log -p) ==="
# On limite l'analyse aux 50 derniers commits pour garder le job rapide.
if git log -p -50 --all -- ':!scripts/check-secrets.sh' | grep -I -E 'ghp_|AKIA[0-9A-Z]{16}|sk_live_|sk_test_' >/dev/null 2>&1; then
    echo "ERREUR: un secret a ete trouve dans l'historique Git (50 derniers commits)."
    ERREURS=$((ERREURS + 1))
else
    echo "OK: aucun secret dans l'historique Git recent."
fi

echo ""
if [[ $ERREURS -eq 0 ]]; then
    echo "AUDIT SECRETS : VALIDE (aucun secret en clair detecte)."
    exit 0
else
    echo "AUDIT SECRETS : ECHEC ($ERREURS anomalie(s))." >&2
    exit 1
fi
