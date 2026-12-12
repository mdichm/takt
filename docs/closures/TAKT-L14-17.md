<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L14-17

- **Ticket** : TAKT-L14-17 — Corriger les anomalies de recette des 29 écrans : session, contrats API, référentiels, profil, audit, seed et contexte RDEP
- **Statut** : Terminé
- **SP** : 13
- **Exigences** : GG-03, GG-04, GG-05, GG-06, GG-07, GG-13, GG-17, ST_TAKT §3.2, ST_TAKT §3.3, ST_TAKT §3.4, ST_TAKT §5.2, ST_TAKT §5.3, TE-API-01, TE-API-02, TE-API-05, TE-API-06, TE-TEST-05, EC-COM-02, EC-COM-03, EC-ADM-02, EC-ADM-04, EC-GES-01, EC-GES-04, EC-GES-05, EC-GES-08, EC-GES-09, EC-GES-11, EC-GES-12, EC-RDEP-01, EC-RDEP-02, EC-RDEP-03, EC-RDEP-04, EC-RDEP-05, apps/frontend/src/lib/amorcage.ts, apps/frontend/src/lib/listes-paginees.ts, apps/frontend/src/hooks/useContexteRepartition.ts, apps/backend/src/modules/common/rbac/filtre-departement.util.ts, packages/db/prisma/seed.ts, apps/frontend/e2e/recette-metier.spec.ts

## Références de preuve

- `b4ba971fc7cfdf5d7332f11c43f5f309b268e1c7` — preuve de niveau **mention explicite du ticket**.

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
