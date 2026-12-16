<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L17-06

- **Ticket** : TAKT-L17-06 — Corriger la portée RBAC de la liste des utilisateurs et les erreurs 500 des endpoints de planning
- **Statut** : Terminé
- **SP** : 8
- **Exigences** : GG-01, GG-03, GG-04, GG-05, GG-06, GG-07, GG-13, GG-15, ST_TAKT §3.2, ST_TAKT §5.2, TE-API-02, TE-API-06, TE-TEST-05, EX-ROL-01, EX-ROL-02, EX-DAT-05, REC-DEMO-01, REC-DEMO-02, REC-DEMO-03, REC-DEMO-04, REC-DEMO-05, apps/backend/src/modules/users/users.service.ts, apps/backend/src/modules/planning/conflict/conflict.controller.ts, apps/backend/src/modules/planning/conflict/conflict.service.ts, apps/backend/src/modules/planning/couverture/couverture.service.ts, apps/backend/src/modules/planning/seances/seances.service.ts, apps/backend/src/modules/common/pipes/zod-validation.interceptor.ts, packages/charge-engine/src/index.ts, packages/conflict-engine/src/index.ts, packages/db/prisma/seed.ts

## Références de preuve

- `e406ef12631eadc2166cdf791ee3a9f44512ddcb` — preuve de niveau **mention explicite du ticket**.

## Qualification

Ce rapport est généré par `docs/tools/build_ticket_evidence.py`. Un commit de
niveau **mention explicite du ticket** prouve que le ticket est cité dans
l'historique, sans prétendre que ce commit implémente à lui seul toutes les
exigences. Un commit de niveau **état du backlog** prouve seulement
l'enregistrement du statut. Les preuves fonctionnelles sont conservées dans
les rapports spécifiques et les artefacts CI associés.

## Vérification

Le présent fichier est contrôlé par `verifier_preuves_tickets()` à partir de
`dist/ticket_evidence.json` et de `docs/tools/tickets_data.py`.
