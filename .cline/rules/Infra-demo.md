---
paths:
  - 'deploy/**'
  - '.github/workflows/**'
  - 'scripts/**'
---

# Infrastructure & Architecture du Serveur de Démo (TAKT)

Ce document décrit l'environnement serveur réel utilisé pour héberger la version de démonstration persistante de TAKT. Tu dois impérativement respecter ces contraintes lors de la création ou de la modification des fichiers Docker, Nginx et CI/CD.

## 1. Spécifications du Serveur & Réseau
- **OS & Hôte :** Ubuntu 26.04 LTS (`mdichm.opik.net`) avec Docker Engine récent (API >= 1.44).
- **Domaine de démo :** `https://takt.mdichm.opik.net`.
- **Orchestration Docker :** Toutes les stacks sont centralisées dans **`/opt/stacks/`** et gérées via **Dockge** (Docker Compose v2, fichier principal nommé `compose.yaml`).
- **Emplacement de cette stack :** `/opt/stacks/takt-demo/`.
- **Stacks existantes à ne JAMAIS modifier ni perturber :** `ai-stack`, `cloud-stack`, `dockge`, `n8n`.

## 2. Reverse Proxy & Règles Réseau Docker (CRITIQUE)
- **Reverse Proxy existant :** **Nginx Proxy Manager (NPM)** tourne déjà sur le serveur, monopolise les ports hôtes **`80` et `443`**, et gère les certificats SSL Let's Encrypt.
- **Réseau externe partagé :** **`proxy-net`** (bridge externe déjà créé sur le serveur).
- **Règles impératives pour `deploy/takt-demo/docker-compose.demo.yml` :**
  1. **Zéro port exposé sur l'hôte :** Ne déclare **aucune** directive `ports:` (ni `80`, ni `443`, ni `8080`, ni `3000`).
  2. **Point d'entrée unique :** Seul `takt-demo-frontend` (port interne `8080`, qui proxifie `/api/v1/` vers `backend`) doit être attaché au réseau externe `proxy-net`.
  3. **Isolation interne :** `takt-demo-backend`, `takt-demo-postgres` et MailHog communiquent uniquement via le réseau interne isolé `takt-internal` (`internal: true`, sans accès Internet direct).
  4. **Watchtower compatible Docker récent :** Utilise impérativement l'image **`nickfedor/watchtower:latest`** (et non `containrrr/watchtower` qui est incompatible avec Docker Engine >= 29) sur un réseau ayant accès à Internet (sans accès à `proxy-net`), avec `--interval 60 --cleanup --label-enable`.
  5. **Routage NPM :** NPM redirige `https://takt.mdichm.opik.net` vers `http://takt-demo-frontend:8080` via `proxy-net` (avec support WebSocket et `proxy_buffering off` sur `/api/v1/events`).

## 3. Stockage Persistant, Secrets & Prisma Hors-Ligne
- **Chemins relatifs obligatoires** (dans `/opt/stacks/takt-demo/`) :
  - Base de données : `./data/postgres:/var/lib/postgresql/data`
  - Secrets montés : `./secrets/...` (générés une seule fois par `scripts/init-demo-secrets.sh`, permissions `600`, jamais commis dans Git).
- **Compatibilité Prisma hors-ligne (IMPORTANT) :**
  - Le conteneur `takt-demo-backend` n'a pas accès à Internet en production/démo (`takt-internal` est isolé).
  - Le `Dockerfile` du backend doit impérativement pré-télécharger le binaire `schema-engine` et générer le client Prisma lors du build (`prisma generate` + téléchargement du moteur Prisma) afin que `prisma migrate deploy` fonctionne sans accès à `binaries.prisma.sh`.
  - Le seed (`prisma/seed.ts`) reste une opération manuelle initiale et ne doit jamais être lancé automatiquement au redémarrage.

## 4. Pipeline CI/CD & Sécurité (Dépôt GitHub Public)
- **Interdictions strictes :**
  - Ne génère **jamais** de commandes SSH directes vers `mdichm.opik.net`.
  - N'utilise **jamais** de `self-hosted` runner GitHub Actions (ce dépôt est public).
- **Flux de déploiement (`develop` -> `takt.mdichm.opik.net`) :**
  1. Un `push` sur `develop` déclenche `.github/workflows/deploy-demo-develop.yml` sur `ubuntu-latest`.
  2. Le workflow exécute d'abord la recette éphémère (`docker-compose.recette.yml`) et valide les healthchecks + smoke tests.
  3. Si tout passe, il publie les images publiques sur GHCR (`ghcr.io/mdichm/takt-frontend` et `ghcr.io/mdichm/takt-backend`) avec les tags `develop` et `sha-${GITHUB_SHA}`.
  4. Watchtower (`nickfedor/watchtower:latest`) met à jour automatiquement `takt-demo-frontend` et `takt-demo-backend` sur le serveur sous 60 secondes.

