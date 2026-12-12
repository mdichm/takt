<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L14-18

- **Ticket** : TAKT-L14-18 — Corriger les anomalies P0 de la recette sur les 29 écrans : sélecteur de version, plan d'études, exports, notifications et i18n
- **Statut** : Terminé
- **SP** : 13
- **Exigences** : GG-03, GG-04, GG-05, GG-13, ST_TAKT §3.2, ST_TAKT §3.3, TE-API-02, TE-TEST-05, EC-COM-02, EC-COM-03, EC-GES-01, EC-GES-02, EC-GES-03, EC-GES-04, EC-GES-05, EC-GES-06, EC-GES-07, EC-GES-08, EC-GES-11, EC-GES-12, EC-RDEP-02, EC-DIR-01, EC-DIR-02, EC-DIR-04, EC-DIR-05, apps/backend/src/modules/common/queue/pg-boss.service.ts, apps/backend/src/modules/exports/export-queue.service.ts, apps/frontend/src/pages/SelecteurVersion.tsx, apps/frontend/src/i18n/fr.ts, apps/frontend/src/stores/useNotifications.ts

## Références de preuve

- `bb76af28992f05881caf593989ed212706a03414` — preuve de niveau **mention explicite du ticket**.
- `2cbd79abbdfe5f12baefdda4617ff46506e4f725` — preuve de niveau **mention explicite du ticket**.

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
