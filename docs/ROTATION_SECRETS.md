# Procédure de rotation des secrets — TAKT

**Ticket :** TAKT-L11-03  
**Objectif :** Décrire la rotation sans downtime des secrets (clé age bootstrap → clé institutionnelle, clés JWT RSA, mots de passe) et la régénération de `.env.prod.enc`.

---

## 1. Principes

- Aucun secret en clair n'est commité dans Git (seul `.env.prod.enc`, chiffré SOPS + age, est versionné).
- La rotation se fait à chaud : les anciennes clés JWT restent acceptées pendant une période de grâce (`JWT_PREVIOUS_KEY_IDS`).
- Le fichier `.env.prod` déchiffré est détruit immédiatement après extraction (`shred`).
- Le worker CP-SAT n'a jamais accès à `DATABASE_URL` ni à aucun secret (GG-10).

---

## 2. Rotation de la clé age (bootstrap → institutionnelle)

La clé age actuelle est une **clé de test bootstrap** générée localement (`~/.config/sops/age/keys.txt`), hors dépôt. Avant la mise en production, l'ops la remplace par la clé institutionnelle.

### 2.1 Génération d'une nouvelle clé age

```bash
# Sur le poste de l'ops (hors depot)
age-keygen > ~/.config/sops/age/keys.txt.institutionnel
chmod 600 ~/.config/sops/age/keys.txt.institutionnel
```

La première ligne du fichier contient la clé publique `age1...`, la seconde la clé privée `AGE-SECRET-KEY-...`.

### 2.2 Réchiffrement de `.env.prod.enc` avec la nouvelle clé

```bash
# 1. Dechiffrer avec l'ancienne clé
AGE_ANCIENNE=$(grep '^AGE-SECRET-KEY' ~/.config/sops/age/keys.txt.ancien)
sops --decrypt --age "$AGE_ANCIENNE" .env.prod.enc > /tmp/env.prod.dechiffre

# 2. Re-chiffrer avec la nouvelle clé publique
AGE_NOUVELLE_PUB=$(grep '^age1' ~/.config/sops/age/keys.txt.institutionnel)
sops --encrypt --age "$AGE_NOUVELLE_PUB" /tmp/env.prod.dechiffre > .env.prod.enc

# 3. Nettoyer le fichier clair
shred -u /tmp/env.prod.dechiffre
```

### 2.3 Mise à jour de `.sops.yaml`

Remplacer le destinataire `age` dans `.sops.yaml` par la nouvelle clé publique institutionnelle.

### 2.4 CI

Définir le secret GitHub Actions `SOPS_AGE_KEY` avec la nouvelle clé privée age. Le job `secrets` de `ci.yml` l'utilise pour déchiffrer `.env.prod.enc`.

---

## 3. Rotation des clés JWT RSA

Les clés JWT vivent dans `secrets/jwt/` (montées dans `/run/secrets/jwt/` par Docker).

### 3.1 Génération d'une nouvelle paire

```bash
mkdir -p secrets/jwt
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out secrets/jwt/active.private.pem
openssl pkey -in secrets/jwt/active.private.pem -pubout -out secrets/jwt/active.public.pem
chmod 600 secrets/jwt/active.private.pem
chmod 644 secrets/jwt/active.public.pem
```

### 3.2 Rotation avec période de grâce

1. Déployer la nouvelle paire : `active.private.pem` / `active.public.pem`.
2. Mettre à jour `JWT_ACTIVE_KEY_ID` si le `kid` change.
3. Ajouter l'ancien `kid` à `JWT_PREVIOUS_KEY_IDS` pour que les tokens déjà émis restent valables jusqu'à leur expiration (15 min).
4. Après l'expiration des anciens tokens, retirer le `kid` de `JWT_PREVIOUS_KEY_IDS`.

Une paire JWT est une rotation de 6 mois (SPEC_SECRETS.md §3).

---

## 4. Rotation des mots de passe (DB, SMTP, S3, Grafana)

Les mots de passe sont stockés dans `.env.prod` (non commité) et extraits dans `secrets/*.txt` par `scripts/decrypt-secrets.sh`.

### 4.1 Procédure

1. Modifier la valeur dans `.env.prod` (clair, temporaire).
2. Ré-chiffrer : `sops --encrypt --age <cle_publique> .env.prod > .env.prod.enc`.
3. Relancer `scripts/decrypt-secrets.sh` pour régénérer `secrets/*.txt`.
4. Redémarrer les conteneurs concernés pour qu'ils montent les nouveaux fichiers secrets.

### 4.2 Interdiction

Ne jamais commettre `.env.prod` en clair. Ne jamais mettre un mot de passe directement dans `environment` de Docker Compose (toujours `*_FILE`).

---

## 5. Vérification post-rotation

```bash
# 1. Le fichier chiffre se dechiffre encore
sops --decrypt --age "$SOPS_AGE_KEY" .env.prod.enc | grep -q 'DATABASE_URL='

# 2. Les secrets individuels sont lisibles
./scripts/decrypt-secrets.sh --dry-run

# 3. Aucun secret en clair dans l'arbre Git
./scripts/check-secrets.sh

# 4. Le backend demarre avec les nouveaux secrets (healthcheck)
curl -f http://localhost:3000/health
```

---

## 6. Rôles

| Acteur | Responsabilité |
|--------|----------------|
| Développeur | Génère la clé bootstrap de test, écrit `scripts/decrypt-secrets.sh`, `.sops.yaml` |
| Ops | Remplace la clé bootstrap par la clé institutionnelle, définit `SOPS_AGE_KEY` en CI |
| Sécurité | Valide `scripts/check-secrets.sh` en CI, audite `git log -p` |
