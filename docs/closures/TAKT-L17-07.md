<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L17-07

- **Ticket** : TAKT-L17-07 — Mettre à niveau Vite 6.4.6 et Vitest 3.x pour corriger l'avis GHSA-p4f5-76q4-ffq7 et assainir le suivi de sécurité
- **Statut** : Terminé
- **SP** : 8
- **Exigences** : GG-02, GG-03, GG-12, GG-13, GG-15, ST_TAKT §0.1, UI_FRONTEND_SPECS §1, TESTS.md §1.1, GHSA-p4f5-76q4-ffq7, scripts/security-allowlist.json, scripts/check_audit.py, apps/frontend/package.json, apps/backend/package.json, packages/charge-engine/package.json, packages/conflict-engine/package.json, packages/contracts/package.json, packages/db/package.json, packages/design-tokens/package.json, packages/solver-client/package.json, .github/GIT_GOVERNANCE.md, .github/PULL_REQUEST_TEMPLATE.md, docs/PV_RECETTE.md

## Références de preuve

- `3262484cbdb97958759a8f550e5e73ee48e98883` — preuve de niveau **mention explicite du ticket**.

## Vérifications exécutées

| Commande | Résultat |
|----------|----------|
| `pnpm install` | Vite 6.4.6, Vitest 3.2.7 et `@vitest/coverage-v8` 3.2.7 installés ; aucune occurrence résiduelle de `vite@5.*`, `vitest@2.*` ni `@vitest/coverage-v8@2.*` dans `pnpm-lock.yaml`. |
| `pnpm test` | 14 tâches réussies (frontend : 112 fichiers de tests, 521 tests). |
| `pnpm typecheck` | 14 tâches réussies. |
| `pnpm lint` | 8 tâches réussies. |
| `pnpm build` | 8 tâches réussies. |
| `pnpm check-openapi` | `docs/openapi.yaml` est synchronisé avec le code applicatif. |
| `pnpm --filter @takt/backend test:integration` | 47 fichiers de tests, 299 tests réussis. |
| `bash scripts/security-audit.sh` | `SECURITY-AUDIT : VALIDE (0 anomalie)` ; toutes les vulnérabilités critical/high sont couvertes par l'allowlist. |
| `python3 docs/tools/verifier_coherence.py` | `✓ Cohérence backlog validée` ; inventaire des 29 écrans cohérent entre routes et documentation. |
| `pnpm --filter @takt/frontend test:coverage` | 112 fichiers de tests réussis ; seuils de couverture non atteints (66,1 % des lignes, 54,61 % des fonctions, 74,27 % des branches, 66,1 % des instructions). |

## Écarts et suites

- **Avis de sécurité résolus** : `1242658` et `1253286` (Vite) et `1139528` (Vitest critique) ont disparu de `pnpm audit --audit-level=high` après la mise à niveau ; leurs entrées ont été retirées de `scripts/security-allowlist.json`.
- **Dette résiduelle** : `tinypool` (`1241260`, `1241261`) reste vulnérable, car Vitest 3.2.7 dépend encore de `tinypool ^1.1.1`. Les autres entrées de l'allowlist (`multer`, `zod`, `react-router`, `glob`, `js-yaml`, `body-parser`, `effect`, `ws`, `tmp`, `picomatch`, `lodash`) y sont rattachées : suivi `TAKT-L17-08`, échéance inchangée au 2027-06-30.
- **Avis de sévérité modérée** : `vitest 1193683` et `@vitest/mocker 1193684` / `1242767` ne relèvent pas du seuil `high` contrôlé par `scripts/check_audit.py` ; ils restent signalés par `pnpm audit` sans être allowlistés.
- **Rapporteurs de couverture** : Vite 6 expose un module virtuel (`\0vite/dynamic-import-helper.js`) dont le chemin contient un octet nul, que les rapporteurs istanbul (`lcov`, `html`) ne savent pas écrire. La couverture est désormais restreinte aux sources applicatives (`include: ['src/**']`), ce qui lève l'incident sans abaisser aucun seuil.
- **Couverture frontend** : le seuil de 80 % n'est pas atteint sur les sources applicatives ; les seuils de `apps/frontend/vitest.config.ts` n'ont pas été abaissés (GG-14). Suivi : `TAKT-L17-09`.
- **Gouvernance** : l'écart « second push » de la PR #202 est consigné dans `docs/PV_RECETTE.md` § 4 bis ; la règle est régularisée dans `.github/GIT_GOVERNANCE.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `.cline/rules/git-ci.md`, `.cline/rules/global-guards.md` et `docs/PLAN_MACRO.md`.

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
