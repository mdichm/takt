# Plan — Corrections de l’audit de la démonstration TAKT

**Date :** 2026-12-13  
**Source :** audit Playwright/axe de `https://takt.mdichm.opik.net`  
**Rapport :** `/tmp/takt-audit-demo/RAPPORT_AUDIT_DEMO_2026-12-13.md`

## Objectif

Corriger les cinq anomalies confirmées par l’audit, sans régression RBAC, sans exposer de jeton au JavaScript et sans modifier le modèle de données.

## Shape du plan

Plan **task-by-task** : les cinq anomalies concernent des sous-systèmes indépendants (session frontend, proxy HTTPS, contexte RDEP, sémantique frontend, documentation/CSP backend). Chaque tâche produit un correctif testable indépendamment.

## Fichiers tarjetas

- `docs/tools/tickets_data.py` — source de vérité des cinq tickets L17.
- `apps/frontend/src/lib/deconnexion.ts` — révocation serveur et purge locale partagées.
- `apps/frontend/src/lib/deconnexion.test.ts` — comportement de révocation et de purge.
- `apps/frontend/src/components/templates/Header/Header.tsx` — action de déconnexion de l’en-tête.
- `apps/frontend/src/components/templates/Header/Header.test.tsx` — test de l’action de l’en-tête.
- `apps/frontend/src/pages/profile/ProfilePage.tsx` — action de déconnexion du profil.
- `apps/frontend/src/app/pages/pages.test.tsx` — test de l’action du profil.
- `apps/frontend/e2e/connexion.spec.ts` — preuve E2E de révocation après déconnexion.
- `apps/backend/src/modules/auth/auth.integration.test.ts` — preuve d’intégration du logout par cookie.
- `deploy/takt-demo/nginx.frontend.conf` — HSTS et CSP.
- `scripts/test-demo-deploy.sh` — assertions de configuration du proxy.
- `apps/frontend/src/hooks/useContexteRepartition.ts` — résolution du libellé départemental.
- `apps/frontend/src/stores/versionStore.ts` — contexte frontend enrichi du libellé.
- `apps/frontend/src/app/pages/EC-RDEP-01.tsx`, `EC-RDEP-02.tsx`, `EC-RDEP-03.tsx`, `EC-RDEP-04.tsx` — titres sans UUID.
- `apps/frontend/src/pages/profile/ProfilFormulaire.tsx`, `ChangementMotDePasse.tsx`, `ThemeSelector.tsx`, `PreferencesNotifications.tsx` — hiérarchie de titres.
- `apps/frontend/src/components/molecules/Paginator.tsx`, `DataTable/DataTable.tsx` — landmarks de pagination.
- `apps/backend/src/bootstrap.ts` — exposition conditionnelle de Swagger.

## Tâche 1 — TAKT-L17-01 : révocation effective de la session

**Fichiers :** `apps/frontend/src/lib/deconnexion.ts`, `deconnexion.test.ts`, `Header.tsx`, `Header.test.tsx`, `ProfilePage.tsx`, `pages.test.tsx`, `apps/frontend/e2e/connexion.spec.ts`, `apps/backend/src/modules/auth/auth.integration.test.ts`.

- [x] Écrire un test rouge prouvant que l’opération appelle `POST /auth/logout` avec `{}` et `sansRefresh: true`, sans refresh automatique.
- [x] Écrire un test rouge prouvant que la session locale est purgée après succès et après échec réseau/API.
- [x] Écrire un test rouge de l’en-tête et du profil prouvant l’appel partagé, la redirection avec remplacement et la protection contre le double clic.
- [x] Implémenter `deconnecterSession()` : requête logout, purge locale garantie dans `finally`, aucune exception réseau non gérée.
- [x] Faire utiliser l’opération partagée par l’en-tête et le profil.
- [x] Étendre l’intégration backend au logout par cookie seul et vérifier l’expiration du cookie et le refus du refresh ultérieur.
- [x] Ajouter le parcours E2E connexion → déconnexion → cookie absent → refresh `401`.

**Vérification :**

```bash
pnpm --filter @takt/frontend test -- --run src/lib/deconnexion.test.ts src/components/templates/Header/Header.test.tsx src/app/pages/pages.test.tsx
pnpm --filter @takt/backend test:integration -- auth.integration.test.ts
pnpm --filter @takt/frontend test:e2e -- connexion.spec.ts
```

## Tâche 2 — TAKT-L17-02 : HSTS sur la démonstration HTTPS

**Fichiers :** `deploy/takt-demo/nginx.frontend.conf`, `scripts/test-demo-deploy.sh`.

- [ ] Écrire une assertion rouge exigeant `Strict-Transport-Security: max-age=31536000` sur les réponses HTTPS.
- [ ] Ajouter HSTS conditionné par le protocole HTTPS transmis au proxy.
- [ ] Vérifier la syntaxe Nginx et l’héritage des en-têtes dans les blocs `location`.

**Vérification :**

```bash
bash scripts/test-demo-deploy.sh
docker run --rm -v "$PWD/deploy/takt-demo/nginx.frontend.conf:/etc/nginx/conf.d/default.conf:ro" nginx:alpine nginx -t
```

## Tâche 3 — TAKT-L17-03 : libellé départemental sur les écrans RDEP

**Fichiers :** `apps/frontend/src/hooks/useContexteRepartition.ts`, `apps/frontend/src/stores/versionStore.ts`, `apps/frontend/src/app/pages/EC-RDEP-01.tsx` à `EC-RDEP-04.tsx`, tests associés.

- [ ] Écrire un test rouge prouvant que le contexte reçoit le libellé du département de portée.
- [ ] Écrire un test rouge prouvant que les quatre titres affichent le libellé et jamais l’UUID.
- [ ] Réutiliser `repartitionApi.listerDepartements()` et le contrat partagé `zDepartement`, sans évolution API/Prisma.
- [ ] Rendre l’enrichissement non bloquant : l’échec de résolution du libellé ne bloque pas le métier et ne substitue jamais l’UUID.

**Vérification :**

```bash
pnpm --filter @takt/frontend test -- --run src/hooks/useContexteRepartition.test.tsx src/app/pages/pages.test.tsx
pnpm --filter @takt/frontend typecheck
```


## Tâche 4 — TAKT-L17-04 : hiérarchie de titres et landmarks uniques

**Fichiers :** composants du profil, `Paginator.tsx`, `DataTable.tsx`, pages admin, `apps/frontend/e2e/accessibilite.spec.ts`.

- [ ] Écrire des tests rouges prouvant `h1 → h2` sur le profil et un seul landmark de pagination par tableau.
- [ ] Corriger les niveaux de titre sans modifier les composants d’état génériques réutilisables.
- [ ] Supprimer le landmark imbriqué de `DataTable` et paramétrer le libellé du `Paginator`.
- [ ] Fournir des libellés distincts aux paginations coexistantes.
- [ ] Ajouter les assertions axe ciblées sans neutraliser de règle.

**Vérification :**

```bash
pnpm --filter @takt/frontend test -- --run src/pages/profile src/components/molecules src/app/pages/pages.test.tsx
pnpm --filter @takt/frontend test:e2e -- accessibilite.spec.ts
```

## Tâche 5 — TAKT-L17-05 : documentation restreinte et CSP durcie

**Fichiers :** `apps/backend/src/bootstrap.ts`, tests backend, `deploy/takt-demo/nginx.frontend.conf`, `scripts/test-demo-deploy.sh`.

- [ ] Écrire un test rouge prouvant que Swagger n’est pas monté en production et reste disponible en test.
- [ ] Monter Swagger seulement hors production, sans nouvelle dépendance ni nouvelle variable obligatoire.
- [ ] Écrire une assertion rouge exigeant `script-src 'self'` et l’absence de `unsafe-eval`/`unsafe-inline` dans `script-src`.
- [ ] Durcir `script-src`; conserver temporairement `style-src 'self' 'unsafe-inline'` car les styles inline React sont encore utilisés.
- [ ] Vérifier le contrat OpenAPI généré.

**Vérification :**

```bash
pnpm --filter @takt/backend test -- bootstrap.test.ts
pnpm check-openapi
bash scripts/test-demo-deploy.sh
```

## Validation finale

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm check-openapi
bash scripts/test-demo-deploy.sh
```

Après déploiement : rejouer les 116 visites RBAC, la révocation après déconnexion, les en-têtes HTTPS, les quatre écrans RDEP, axe-core et la CSP.

## Review Focus

- révocation réussie et échec réseau : purge locale toujours effectuée ;
- logout sans tentative implicite de refresh ;
- libellé RDEP absent ou en erreur : aucun UUID et aucun blocage métier ;
- plusieurs paginations sur un même écran : landmarks uniques ;
- production : `/api/docs` absent, CSP sans `unsafe-eval` dans `script-src`.
