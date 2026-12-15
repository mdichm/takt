<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L16-01

- **Ticket** : TAKT-L16-01 — Déployer la démonstration TAKT persistante sur Docker/Dockge avec publication GHCR
- **Statut** : Terminé
- **SP** : 8
- **Exigences** : GG-03, GG-11, GG-12, GG-13, GG-16, TE-TEST-05, deploy/takt-demo/docker-compose.demo.yml, scripts/init-demo-secrets.sh, scripts/test-demo-deploy.sh, .github/workflows/deploy-demo-develop.yml, docs/DEMO_SERVEUR.md

## Références de preuve

- `ee1d550d5081ad0eda2d1cb68b36b0a0e4362b38` — correctif du moteur Prisma hors-ligne, preuve de niveau **mention explicite du ticket**.
- `b08c5bb2df6517ef4a2c3f8b8e78b018ef6d44dc` — commit de fusion sur `develop`, preuve de niveau **mention explicite du ticket**.

## Qualification

Ce rapport est généré par `docs/tools/build_ticket_evidence.py`. Un commit de
niveau **mention explicite du ticket** prouve que le ticket est cité dans
l'historique, sans prétendre que ce commit implémente à lui seul toutes les
exigences. Un commit de niveau **état du backlog** prouve seulement
l'enregistrement du statut. Les preuves fonctionnelles sont conservées dans
les rapports spécifiques et les artefacts CI associés.

## Vérification

Le présent fichier est contrôlé par `verifier_preuves_tickets()` à partir de
`docs/ticket_evidence.json` et de `docs/tools/tickets_data.py`.

## Preuves de vérification exécutées

- `./scripts/test-demo-deploy.sh` → `Contrôle du déploiement de démonstration TAKT : OK`.
- `docker compose -f deploy/takt-demo/docker-compose.demo.yml config --quiet` → code de sortie 0 ; services résolus : `postgres`, `backend`, `frontend`, `mock-smtp`, `watchtower`.
- `nginx -t` sur l'image `nginx:alpine` avec `deploy/takt-demo/nginx.frontend.conf` → `syntax is ok` et `test is successful`.
- Parsing PyYAML de `deploy-demo-develop.yml`, `ci.yml` et `docker-compose.demo.yml` → `YAML valide : 3 fichiers`.
- `./scripts/license-check.sh` → `LICENSE-CHECK : VALIDE (0 fichier sans en-tête AGPL)`.
- `python3 -m unittest -v docs/tools/test_verifier_coherence.py` → 12 tests réussis.
- `python3 docs/tools/verifier_coherence.py` → `✓ Cohérence backlog validée`.
- `pnpm lint && pnpm typecheck && pnpm test` → 14 tâches réussies ; frontend : 111 fichiers de test et 512 tests réussis.

La publication effective des images sur GHCR est produite par le workflow `deploy-demo-develop.yml` après fusion sur `develop` ; le passage des deux packages en visibility publique est une action manuelle documentée dans `docs/DEMO_SERVEUR.md`.

### Preuves du correctif « moteur Prisma hors-ligne »

- Build de l'image backend → `#62 DONE 25.1s` (image `takt-backend:fix-prisma-offline`).
- `prisma migrate deploy` sur un réseau Docker **sans Internet** avec PostgreSQL 16 réel → `All migrations have been successfully applied` (26 migrations, dont `20261214000000_ajout_auth_rate_limit_bucket`).
- `prisma migrate status` dans la même condition → `26 migrations found in prisma/migrations` puis `Database schema is up to date!`.
- Hors-ligne et base injoignable → `Error: P1001: Can't reach database server at 127.0.0.1:5432` : aucune tentative de téléchargement depuis `binaries.prisma.sh`.
- Exécution du moteur embarqué → `schema-engine-cli d1b3f377ca835d73fd50954a5e22128b9ebdd6b8`.
- Fail-fast des migrations : sans `set -e` le backend démarrait malgré l'échec ; avec `set -eu` le conteneur sort avec le code **1**.
- Démarrage du backend corrigé → `/health` répond `{"status":"ok","uptime":1,"version":"1.0.0"}`.
- `./scripts/test-demo-deploy.sh` → `Contrôle du déploiement de démonstration TAKT : OK` (rouge sur l'état défectueux, vert sur le correctif).
- `docker compose config --quiet` sur `docker-compose.recette.yml` et `deploy/takt-demo/docker-compose.demo.yml` → code de sortie 0.
- `./scripts/license-check.sh` → `LICENSE-CHECK : VALIDE (0 fichier sans en-tête AGPL)`.
- `python3 docs/tools/verifier_coherence.py` → `✓ Cohérence backlog validée`.

