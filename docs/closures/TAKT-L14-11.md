<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L14-11

- **Ticket** : TAKT-L14-11 — Corriger le proxy API nginx (resolver DNS absent, 502 au login) et réactiver les parcours E2E métier
- **Statut** : Terminé
- **SP** : 2
- **Exigences** : apps/frontend/nginx.conf, scripts/recette-metier.sh, .github/workflows/deploy-recette.yml, .github/workflows/ci.yml, apps/frontend/e2e/recette-metier.spec.ts, TE-TEST-05, GG-12

## Références de preuve

- `3a81ce96a6c9004c0659476a3e2c1ef969853d5c` — preuve de niveau **mention explicite du ticket**.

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
