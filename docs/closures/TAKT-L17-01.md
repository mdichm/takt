<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L17-01

- **Ticket** : TAKT-L17-01 — Révoquer réellement la famille de refresh tokens lors de la déconnexion frontend
- **Statut** : Terminé
- **SP** : 5
- **Exigences** : GG-03, GG-04, GG-05, GG-06, GG-11, GG-13, GG-17, EX-SEC-01, TE-API-01, TE-API-02, TE-API-05, TE-TEST-05, EC-COM-02, EC-COM-03, apps/frontend/src/lib/deconnexion.ts, apps/frontend/src/components/templates/Header/Header.tsx, apps/frontend/src/pages/profile/ProfilePage.tsx, apps/backend/src/modules/auth/auth.integration.test.ts

## Références de preuve

- `180ecd6730691a9e5d38e0b3f4e4af4db69e5aab` — preuve de niveau **mention explicite du ticket**.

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
