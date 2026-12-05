# Certificats TLS de production

Ce dossier est monté en lecture seule dans le conteneur Nginx de production
(`docker-compose.prod.yml`) :

```yaml
- ./certs:/etc/nginx/certs:ro
```

Le contenu de ce dossier **n'est jamais versionné** : les clés privées et les
certificats sont des secrets (GG-11). Le `.gitignore` de la racine ignore
`certs/*` et n'excepte que ce fichier de documentation.

## Fichiers attendus

| Fichier dans `certs/` | Emplacement dans le conteneur | Usage |
| --- | --- | --- |
| `fullchain.pem` | `/etc/nginx/certs/fullchain.pem` | Certificat + chaîne de confiance |
| `privkey.pem` | `/etc/nginx/certs/privkey.pem` | Clé privée correspondante |

Ces deux noms sont référencés par `nginx.prod.conf` (directives
`ssl_certificate` et `ssl_certificate_key`).

## Provisionnement

Les certificats sont émis par Let's Encrypt (cf. `docs/DEPLOIEMENT.md` §2.4).
La procédure usuelle, exécutée sur l'hôte de production :

```bash
# 1. Obtention du certificat pour le domaine interne
certbot certonly --webroot -w /var/www/certbot \
  -d takt.internal -d www.takt.internal

# 2. Publication dans le dossier monté par Nginx
cp /etc/letsencrypt/live/takt.internal/fullchain.pem certs/fullchain.pem
cp /etc/letsencrypt/live/takt.internal/privkey.pem   certs/privkey.pem

# 3. Restriction des permissions (lecture par l'utilisateur nginx du conteneur)
chmod 644 certs/fullchain.pem certs/privkey.pem
```

Le renouvellement (renouvellement automatique Let's Encrypt à 30 jours) impose
de rejouer l'étape 2 puis de recharger Nginx :

```bash
docker compose -f docker-compose.prod.yml exec nginx nginx -s reload
```

## Vérification

```bash
docker compose -f docker-compose.prod.yml exec nginx nginx -t
```

Sans `fullchain.pem` et `privkey.pem`, le conteneur Nginx refuse de démarrer :
c'est le comportement attendu en production, où TLS est obligatoire
(`DEP-SEC-01`).
