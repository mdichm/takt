# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
# ============================================================================
# TAKT — Déchiffrement des secrets (SOPS + age) et peuplement des Docker secrets
# Fichier : scripts/decrypt-secrets.sh
# Ticket : TAKT-L11-03
#
# Dechiffre .env.prod.enc (chiffre SOPS + age) et extrait les secrets individuels
# dans le repertoire secrets/ pour les monter comme fichiers Docker secrets.
#
# Modes :
#   --dry-run   affiche le plan sans rien ecrire (utilisable en CI)
#   --verify    aller-retour re-chiffre puis re-dechiffre (test de rotation)
#
# Les valeurs de secrets ne sont JAMAIS journalisees, seuls les noms de fichiers
# produits le sont.
#
# Aucun secret en clair n'est commite dans Git ; .env.prod.enc est le seul fichier
# versionne (chiffre au repos).
# ============================================================================
set -euo pipefail

RACINE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RACINE"

ENC_FILE=".env.prod.enc"
SECRETS_DIR="secrets"
JWT_DIR="secrets/jwt"

usage() {
    cat <<EOF
Usage: $0 [--dry-run] [--verify]

Options:
  --dry-run   Affiche le plan de dechiffrement sans rien ecrire.
  --verify    Effectue un aller-retour rechiffrement/dechiffrement pour
              valider la cle age (test de rotation).
  -h, --help  Affiche cette aide.

Variables d'environnement:
  SOPS_AGE_KEY      Cle privee age (ou chemin vers un fichier contenant la cle).
                    Defaut: ~/.config/sops/age/keys.txt
EOF
    exit 0
}

DRY_RUN=false
VERIFY=false

while [[ $# -gt 0 ]]; do
    case "$1" in
        --dry-run) DRY_RUN=true; shift ;;
        --verify)  VERIFY=true; shift ;;
        -h|--help) usage ;;
        *) echo "Argument inconnu: $1" >&2; usage ;;
    esac
done

for tool in sops age; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        echo "ERREUR: l'outil '$tool' est introuvable. Installez-le (SPEC_SECRETS.md §6.1)." >&2
        exit 1
    fi
done

resolve_age_key() {
    if [[ -n "${SOPS_AGE_KEY:-}" ]]; then
        if [[ -f "$SOPS_AGE_KEY" ]]; then
            cat "$SOPS_AGE_KEY"
        else
            printf '%s\n' "$SOPS_AGE_KEY"
        fi
    elif [[ -f ~/.config/sops/age/keys.txt ]]; then
        cat ~/.config/sops/age/keys.txt
    else
        echo "ERREUR: aucune cle age trouvee. Definissez SOPS_AGE_KEY ou creez ~/.config/sops/age/keys.txt." >&2
        echo "        (generation: age-keygen > ~/.config/sops/age/keys.txt)" >&2
        exit 1
    fi
}

AGE_KEY="$(resolve_age_key)"

# La cle publique n'est necessaire que pour le mode --verify (rechiffrement).
# En mode --dry-run et dechiffrement simple, seule la cle privee (SOPS_AGE_KEY)
# suffit. Sur le runner CI, seul SOPS_AGE_KEY est injecte ; le fichier
# ~/.config/sops/age/keys.txt n'y est pas present.
if [[ "$VERIFY" == true ]]; then
    ENC_RECIPIENT="$(grep -o 'age1[A-Za-z0-9]*' ~/.config/sops/age/keys.txt 2>/dev/null || true)"
    if [[ -z "${ENC_RECIPIENT:-}" ]]; then
        echo "ERREUR: aucune cle publique age trouvee dans ~/.config/sops/age/keys.txt." >&2
        echo "        La cle publique est requise pour le mode --verify (rechiffrement)." >&2
        exit 1
    fi
fi

if [[ ! -f "$ENC_FILE" ]]; then
    echo "ERREUR: $ENC_FILE introuvable. Generez-le avec sops --encrypt --age <cle_publique> .env.prod > .env.prod.enc" >&2
    exit 1
fi
if [[ "$VERIFY" == true ]]; then
    echo "Mode verif : aller-retour dechiffrement/rechiffrement/dechiffrement de $ENC_FILE"
    CLAIR1="$(mktemp)"
    CLAIR2="$(mktemp)"
    REENC="/tmp/_takt_reenc.enc"
    sops --decrypt --age "$AGE_KEY" "$ENC_FILE" > "$CLAIR1"
    sops --encrypt --age "$ENC_RECIPIENT" "$CLAIR1" > "$REENC"
    sops --decrypt --age "$AGE_KEY" "$REENC" > "$CLAIR2"
    if ! diff -q "$CLAIR1" "$CLAIR2" >/dev/null 2>&1; then
        echo "ERREUR: l'aller-retour ne restitue pas le contenu clair identique." >&2
        rm -f "$CLAIR1" "$CLAIR2" "$REENC"
        exit 1
    fi
    rm -f "$CLAIR1" "$CLAIR2" "$REENC"
    echo "OK: verifie — aller-retour reussi (contenu clair identique)."
fi

if [[ "$DRY_RUN" == true ]]; then
    echo "Mode dry-run (aucune ecriture):"
    echo "  Fichier chiffre source : $ENC_FILE"
    echo "  Cle age                : resout via SOPS_AGE_KEY ou ~/.config/sops/age/keys.txt"
    echo "  Repertoire de sortie   : $SECRETS_DIR/"
    echo "  Secrets a extraire     : database_url, postgres_password, smtp_password,"
    echo "                           pgbackrest_s3_key, pgbackrest_s3_secret, grafana_admin_password"
    echo "                           + paire RSA JWT (secrets/jwt/)"
    echo "  Permissions            : 600 pour les fichiers secrets, 600/644 pour la paire RSA"
    echo "OK: plan valide — aucun fichier n'a ete modifie."
    exit 0
fi

echo "Dechiffrement de $ENC_FILE (SOPS + age) -> repertoire $SECRETS_DIR/"

ENV_DECRYPTED="$(mktemp)"
trap 'rm -f "$ENV_DECRYPTED"' EXIT

sops --decrypt --age "$AGE_KEY" "$ENC_FILE" > "$ENV_DECRYPTED"

extract_var() {
    local nom="$1"
    # `grep -m1` remplace `grep | head -1` : ce dernier fermait le tube
    # prematurement, ce qui pouvait tuer grep de SIGPIPE sous `pipefail`.
    grep -m1 -E "^${nom}=" "$ENV_DECRYPTED" | cut -d= -f2- | sed -e "s/^['\"]//" -e "s/['\"]$//" || true
}

mkdir -p "$SECRETS_DIR" "$JWT_DIR"

declare -A SECRET_MAP
SECRET_MAP[database_url]="DATABASE_URL"
SECRET_MAP[postgres_password]="POSTGRES_PASSWORD"
SECRET_MAP[smtp_password]="SMTP_PASSWORD"
SECRET_MAP[pgbackrest_s3_key]="PGBACKREST_S3_KEY"
SECRET_MAP[pgbackrest_s3_secret]="PGBACKREST_S3_SECRET"
SECRET_MAP[grafana_admin_password]="GRAFANA_ADMIN_PASSWORD"

for fichier in "${!SECRET_MAP[@]}"; do
    var="${SECRET_MAP[$fichier]}"
    valeur="$(extract_var "$var")"
    if [[ -z "$valeur" ]]; then
        echo "ATTENTION: variable '$var' absente de $ENC_FILE — fichier '$fichier.txt' non cree." >&2
        continue
    fi
    printf '%s\n' "$valeur" > "$SECRETS_DIR/$fichier.txt"
    chmod 600 "$SECRETS_DIR/$fichier.txt"
    echo "  secrets: $SECRETS_DIR/$fichier.txt (600)"
done

if [[ ! -f "$JWT_DIR/active.private.pem" || ! -f "$JWT_DIR/active.public.pem" ]]; then
    echo "  generation d'une paire RSA JWT par absence de cle existante (setup initial)"
    umask 077
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$JWT_DIR/active.private.pem" 2>/dev/null
    openssl pkey -in "$JWT_DIR/active.private.pem" -pubout -out "$JWT_DIR/active.public.pem" 2>/dev/null
    chmod 600 "$JWT_DIR/active.private.pem"
    chmod 644 "$JWT_DIR/active.public.pem"
else
    echo "  paire RSA JWT deja presente (conservee)"
fi

echo "  secrets: $JWT_DIR/active.private.pem (600)"
echo "  secrets: $JWT_DIR/active.public.pem (644)"

echo "OK: dechiffrement termine. Aucun secret n'a ete journalise (noms de fichiers uniquement)."

