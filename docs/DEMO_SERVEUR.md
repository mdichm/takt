# Démonstration TAKT persistante sur Docker/Dockge

> **Ticket :** TAKT-L16-01  
> **Lot :** L16 — Démonstration persistante  
> **Cible :** serveur Ubuntu, accès Internet en HTTPS via Nginx Proxy Manager (NPM)  
> **Domaine de démonstration :** `takt.mdichm.opik.net`

## 1. Objectif et périmètre

Cette stack rend TAKT accessible publiquement en HTTPS à des centenaires ou partenaires de démonstration. Elle sert une base PostgreSQL persistante, mais ne contient aucune donnée de production. Les images proviennent de la branche `develop` et sont publiées automatiquement sur GitHub Container Registry (GHCR).

La stack ne modifie pas `ai-stack`, `cloud-stack`, `dockge` ou `n8n`. NPM reste l'unique point d'entrée et Docker ne publie aucun port de la stack TAKT.

## 2. Architecture

```text
Internet
   │ HTTPS :443
   ▼
Nginx Proxy Manager ───── proxy-net ─────┐
   │                                     ▼
   │                              takt-demo-frontend :8080
   │                                     │ /api/*
   │                                     ▼
   └── takt-internal (internal: true) ─ takt-demo-backend :3000
                                         │
                                         ▼
                                  takt-demo-postgres :5432
                                  ./data/postgres (persistant)

Watchtower ── watchtower-egress ── GHCR
```

- `takt-internal` est un réseau Docker interne, sans route Internet.
- `proxy-net` est le réseau externe existant de NPM.
- Le frontend est le seul service raccordé à `proxy-net`.
- Watchtower possède un réseau de sortie distinct et ne reçoit aucun secret.
- Le mock SMTP est interne : il ne reçoit aucun message depuis Internet.

## 3. Prérequis serveur

1. Ubuntu 24.04 LTS à jour, avec Docker Engine et le plugin Compose v2 ;
2. Dockge installé et le stack `dockge` actif ;
3. NPM actif, avec le réseau externe `proxy-net` ;
4. un enregistrement DNS `takt.mdichm.opik.net` pointant vers l'adresse IPv4 du serveur ;
5. un pare-feu ou filtre permettant `80/tcp` et `443/tcp` seulement depuis Internet ;
6. une sauvegarde externe disponible pour les dump PostgreSQL.

Vérification du réseau externe avant de créer la stack :

```bash
docker network inspect proxy-net --format '{{.Name}}'
```

## 4. Installation dans Dockge

Créer le dossier `/home/mehdi/stacks/takt-demo/` et y copier :

- `deploy/takt-demo/docker-compose.demo.yml` ;
- `deploy/takt-demo/nginx.frontend.conf` ;
- `deploy/takt-demo/.env.example` ;
- `scripts/init-demo-secrets.sh`.

Tous les chemins du Compose sont relatifs au dossier de la stack. Les secrets ne sont jamais versionnés.

```bash
cd /home/mehdi/stacks/takt-demo
cp .env.example .env
chmod +x init-demo-secrets.sh
./init-demo-secrets.sh ./secrets
```

Le script est idempotent : il ne remplace aucun secret existant, crée la paire RSA JWT et applique les permissions `700` sur les dossiers et `600` sur les fichiers. Sa sortie ne contient aucune valeur secrète.

Créer ensuite la stack dans Dockge avec le dossier `/home/mehdi/stacks/takt-demo/`. Avant de cliquer sur **Deploy**, utiliser **Validate** ou, dans le terminal du serveur :

```bash
docker compose -f docker-compose.demo.yml config --quiet
```

## 5. Données de démonstration

Le seed est **volontairement absent du démarrage automatique** : il réinitialise les mots de passe des comptes et l'état de la version de démonstration. Il ne doit donc jamais être exécuté à chaque redémarrage ou mise à jour.

Pour l'initialisation initiale, ou après une réinitialisation volontaire :

```bash
cd /home/mehdi/stacks/takt-demo
docker compose -f docker-compose.demo.yml exec -T \
  -e NODE_ENV=development \
  -e DATABASE_URL="$(cat secrets/database_url.txt)" \
  -e SEED_DEMO_PASSWORD="$(cat secrets/seed_demo_password.txt)" \
  backend sh -c "cd /app/packages/db && ./node_modules/.bin/tsx prisma/seed.ts"
```

Les comptes créés sont `admin@takt.internal`, `gest@takt.internal`, `rdep@takt.internal` et `dir@takt.internal`. Leur mot de passe commun est celui de `secrets/seed_demo_password.txt` ; il ne doit pas être communiqué dans un canal public non maîtrisé.

## 6. Configuration de Nginx Proxy Manager

Créer un hôte proxy avec :

| Champ | Valeur |
| --- | --- |
| Domain Names | `takt.mdichm.opik.net` |
| Scheme | `http` |
| Forward Hostname / IP | `takt-demo-frontend` |
| Forward Port | `8080` |
| Block Common Exploits | activé |
| Websockets Support | activé |
| Force SSL | activé |
| HTTP/2 | activé |

Le certificat Let's Encrypt doit être obtenu après la création de l'hôte. Pour le flux SSE `/api/v1/events`, ajouter dans la configuration avancée de l'hôte NPM :

```nginx
proxy_buffering off;
proxy_read_timeout 3600s;
```

Le cookie de rafraîchissement étant toujours `Secure`, le test public doit être réalisé en HTTPS.

## 7. Images GHCR et mises à jour automatiques

Le workflow `.github/workflows/deploy-demo-develop.yml` est déclenché par chaque push sur `develop`. Il valide une stack éphémère, puis publie :

```text
ghcr.io/mdichm/takt-frontend:develop
ghcr.io/mdichm/takt-frontend:sha-<commit>
ghcr.io/mdichm/takt-backend:develop
ghcr.io/mdichm/takt-backend:sha-<commit>
```

Après la première publication, rendre les deux packages **Publics** dans les paramètres de chaque package GHCR. Cette opération est unique et permet à Watchtower de tirer les images sans identifiant de registre.

Watchtower surveille le tag `develop` toutes les 60 secondes. Seuls le frontend et le backend portent le label d'activation ; PostgreSQL, MailHog et Watchtower ne sont jamais mis à jour automatiquement. Une image backend applique les migrations Prisma avant de démarrer NestJS.

### 7.1 Moteur Prisma hors-ligne

Le réseau `takt-internal` est isolé : le backend ne peut pas joindre `binaries.prisma.sh`. Le moteur `schema-engine` est donc **pré-téléchargé et embarqué dans l'image** au moment du build :

- l'installation impose la cible `debian-openssl-3.0.x` (`PRISMA_CLI_BINARY_TARGETS`), correspondant à la Debian 12 de l'image ;
- le binaire est copié vers `/opt/prisma/schema-engine` et son exécution est vérifiée (`--version`) : **le build échoue** si le moteur est absent ou non exécutable ;
- `PRISMA_SCHEMA_ENGINE_BINARY=/opt/prisma/schema-engine` est exportée dans l'image, ce qui empêche le CLI de résoudre un nom de binaire dépendant de la détection OpenSSL et de partir à la recherche d'un téléchargement ;
- `libssl3` est installé explicitement dans l'image, car le binaire OpenSSL 3.0 en est lié dynamiquement.

Conséquence : `prisma migrate deploy` s'exécute **sans accès à Internet**. Si les migrations échouent, le conteneur backend s'arrête (code de sortie non nul) au lieu de démarrer sur un schéma incomplet : le healthcheck reste alors `unhealthy` et l'anomalie est visible dans `docker compose logs backend`.

Le succès du workflow GHCR signifie que l'image est disponible, pas que le serveur l'a déjà déployée. Vérifier le déploiement effectif dans Dockge ou avec :

```bash
docker inspect takt-demo-backend --format '{{index .Config.Labels "org.opencontainers.image.revision"}}'
docker inspect takt-demo-frontend --format '{{index .Config.Labels "org.opencontainers.image.revision"}}'
```

## 8. Sauvegarde et restauration

Une copie du répertoire PostgreSQL pendant son écriture n'est pas une sauvegarde cohérente. Utiliser `pg_dump` :

```bash
cd /home/mehdi/stacks/takt-demo
mkdir -p backups
docker compose -f docker-compose.demo.yml exec -T postgres \
  pg_dump -U takt -d takt --format=custom > "backups/takt-$(date +%F-%H%M%S).dump"
```

Copier régulièrement les dumps sur un support hors serveur et tester la restauration. Exemple de restauration dans une base vide :

```bash
cat backups/takt-AAAA-MM-JJ-HHMMSS.dump | \
  docker compose -f docker-compose.demo.yml exec -T postgres \
  pg_restore -U takt -d takt --clean --if-exists
```

## 9. Rollback

1. identifier le SHA connu et sain dans GHCR ou dans l'historique du workflow ;
2. suspendre temporairement Watchtower ;
3. remplacer `IMAGE_TAG=develop` par `IMAGE_TAG=sha-<sha-con>` dans `.env` ;
4. recréer uniquement les deux images applicatives :

```bash
docker compose -f docker-compose.demo.yml pull frontend backend
docker compose -f docker-compose.demo.yml up -d frontend backend
```

5. vérifier la santé de l'application ;
6. réactiver ensuite le suivi de `develop` si nécessaire.

Ne jamais utiliser `down -v` sur cette stack : cela supprimerait le volume de données. La commande à éviter est `docker compose down -v`.

## 10. Vérifications d'exploitation

```bash
docker compose -f docker-compose.demo.yml ps
docker compose -f docker-compose.demo.yml logs --tail=100 backend
curl --fail https://takt.mdichm.opik.net/health
```

Le healthcheck applicatif canonique est `/health` via le proxy frontend. Vérifier également :

- le certificat TLS valide et le renouvellement automatique ;
- la connexion des quatre rôles ;
- la rotation du cookie de rafraîchissement ;
- la réception des notifications dans MailHog ;
- l'absence de conteneur en état `unhealthy` ;
- l'espace disque dans `data/postgres` et `backups`.

## 11. Sécurité et limites

- Le socket Docker est accessible uniquement par Watchtower ; ce service est volontairement très privilégié.
- Les images GHCR sont publiques : aucun secret ne doit être copié dans une image ou un layer Docker.
- Les comptes de démonstration ne sont pas des comptes de production ; rotation du mot de passe à chaque ouverture à un public non maîtrisé.
- MailHog simule SMTP et ne doit pas recevoir de données sensibles.
- Cette architecture convient à une démonstration, pas à une production : elle automatise les migrations sur une base persistante sans sauvegarde automatique avant migration.
- Une migration incompatible avec la version précédente impose de tester la restauration avant d'accepter le déploiement.

## 12. Diagnostic

| Symptôme | Contrôle |
| --- | --- |
| NPM renvoie 502 | `docker compose ps`, puis `docker inspect takt-demo-frontend` |
| API renvoie 502 | vérifier `takt-demo-backend`, le healthcheck et le resolver Docker |
| Image non mise à jour | vérifier le digest GHCR, le tag du conteneur et les logs Watchtower |
| Migration échouée | consulter les logs backend ; ne pas recréer la base pour masquer l'erreur |
| Cookie absent | vérifier que l'URL est HTTPS et que `Secure` est bien actif |
| SSE interrompu | désactiver le buffering dans la configuration avancée NPM |
| Base apparemment vide | vérifier le montage `./data/postgres` et ne pas exécuter `down -v` |

