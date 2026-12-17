<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L17-10

- **Ticket** : TAKT-L17-10 — Corriger le 500 de couverture dans l'image Docker et masquer les rôles privilégiés aux rôles départementaux
- **Statut** : Terminé
- **SP** : 5
- **Exigences** : GG-01, GG-03, GG-04, GG-05, GG-06, GG-13, GG-15, ST_TAKT §3.2, ST_TAKT §5.2, TE-API-02, TE-API-06, TE-TEST-05, EX-ROL-01, EX-ROL-02, REC-DEMO-01, REC-DEMO-03

## Cause racine

L'image backend publiée créait un lien workspace `@takt/charge-engine` vers
`/app/packages/charge-engine`, mais le runner Docker ne copiait ni le manifeste
ni les artefacts `dist` de ce package. L'import dynamique Node déclenchait donc
`ERR_MODULE_NOT_FOUND` et l'endpoint `/versions/:id/couverture` répondait 500.

Par ailleurs, le filtre de portée de `UsersService.listUsers` reposait
uniquement sur `departementId`. Un compte `admin` ou `dir` rattaché au même
département qu'un `rdep` ou un `gest` apparaissait donc dans leur annuaire.

## Corrections

- Copie de `@takt/charge-engine/dist` et de son manifeste dans l'image runner.
- Ajout d'un import ESM des moteurs de planning dans la CI de l'image backend.
- Ajout d'un contrôle contractuel des artefacts du moteur dans
  `scripts/test-demo-deploy.sh`.
- Exclusion des rôles `admin` et `dir` pour les listes departmentalisées ;
  conservation de la portée globale de `admin` et `dir`.

## Vérifications exécutées

| Commande | Résultat |
|----------|----------|
| `pnpm --filter @takt/backend exec vitest run --config vitest.integration.config.ts src/modules/users/rbac.service.integration.test.ts` | RED initial : l'admin du département apparaissait dans la liste RDEP ; GREEN final : 13 tests réussis. |
| `bash scripts/test-demo-deploy.sh` | RED initial : artefact `/app/packages/charge-engine/dist` absent du Dockerfile ; GREEN final : `Contrôle du déploiement de démonstration TAKT : OK`. |
| `docker build -t takt/backend:l17-10 -f apps/backend/Dockerfile .` | Image construite (`BUILD_CODE=0`) ; artefacts `dist/index.js` et `package.json` présents dans le runner. |
| Import Node dans `takt/backend:l17-10` | `MOTEURS_ESM_OK` ; `computeCouverture` et `detectConflicts` disponibles (`code=0`). |
| `pnpm test` | 14 tâches réussies ; backend : 62 fichiers, 471 tests. |
| `pnpm typecheck` | 14 tâches réussies. |
| `pnpm lint` | 8 tâches réussies. |
| `pnpm build` | 8 tâches réussies. |
| `pnpm check-openapi` | `docs/openapi.yaml` est synchronisé avec le code applicatif. |
| `pnpm --filter @takt/backend test:integration` | 47 fichiers de tests, 301 tests réussis. |
| Recette Docker seedée | `GET /users` RDEP : HTTP 200, rôles `gest`/`rdep` uniquement ; `GET /versions/:id/couverture` : HTTP 200 direct et via le proxy frontend. |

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
