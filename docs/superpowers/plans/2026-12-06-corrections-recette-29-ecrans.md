# Plan d’implémentation — Corrections des anomalies de recette sur 29 écrans

**Date** : 2026-12-06
**Statut** : plan approuvé, prêt à exécuter par tâches
**Périmètre** : anomalies observées sur les 29 écrans pour les rôles `admin`, `gest`, `rdep` et `dir`
**Campagne de référence** : 116 visites, routes interdites incluses

## 1. Objectif

Supprimer les anomalies de recette sans refonte fonctionnelle ni modification du périmètre métier :

- éviter les requêtes métier avant la résolution de la session ;
- uniformiser la lecture des listes paginées ;
- corriger les erreurs Prisma du filtre RBAC des référentiels ;
- garantir un état final pour le profil, l’audit et les écrans RDEP ;
- réinitialiser un contexte de répartition complet en recette ;
- conserver les redirections RBAC et la destination post-connexion propres à chaque rôle.

## 2. Décisions actées

### 2.1 Destination post-connexion

La destination officielle reste `REDIRECTION_PAR_DEFAUT` dans `apps/frontend/src/app/routes.ts` :

| Rôle | Destination |
|---|---|
| `admin` | `/admin/users` |
| `gest` | `/ges/init` |
| `rdep` | `/rdep/allocation` |
| `dir` | `/dir/scenario` |

Cette décision est documentée dans `docs/PV_RECETTE.md` (`REC-06`) et couverte par `apps/frontend/src/app/routes.test.ts`. `GuestGuard` doit utiliser la même table ; `/dashboard` n’est pas la destination par défaut d’un rôle.

### 2.2 Forme des réponses de listes

Le frontend doit tolérer les deux formes déjà produites par le backend :

- `data: T[]` ;
- `data: { items: T[]; meta: PaginationMeta }`.

La correction est une normalisation à la frontière, pas une modification indiscriminée de tous les endpoints.

### 2.3 Filtre RBAC des référentiels

`Departement` est filtré par `id`, et non par `departementId`. `Utilisateur` conserve son filtre par `departementId` si le modèle le confirme.

### 2.4 Isolation du worker

Aucun changement au worker CP-SAT, à son image Docker ou à son accès base de données. Le plan ne touche pas au modèle Prisma sauf si une vérification du seed révèle une impossibilité documentée ; dans ce cas, migration et `down.sql` seraient exigées par GG-08.

## 3. Causes racines et anomalies couvertes

| ID | Cause racine | Symptôme de recette | Tâche |
|---|---|---|---|
| A-01 | Requêtes métier possibles avant résolution de la session | `401` initiaux, états incohérents | 1 |
| A-02 | Retry global sur erreurs HTTP non transitoires | Rafraîchissements répétés, bruit réseau | 2 |
| A-03 | Schéma de liste trop restrictif | Erreurs de validation sur `data.items` | 3 |
| A-04 | Dashboard validé contre l’enveloppe et non son contenu | Dashboard bloqué | 4 |
| A-05 | `departementId` injecté sur `Departement` | `500` Prisma | 5 |
| A-06 | URL frontend des types d’enseignement incorrecte | `404` sur un onglet | 6 |
| A-07 | Profil non conditionné à la session authentifiée | Profil bloqué | 7 |
| A-08 | Audit en état `chargement` forcé | Chargement perpétuel | 8 |
| A-09 | Seed sans version `initial` exploitable | RDEP bloqué par « Contexte manquant » | 9 |
| A-10 | Contexte RDEP non initialisé de façon centralisée | Cinq écrans RDEP inutilisables | 10 |
| A-11 | `GuestGuard` redirige vers `/dashboard` | Destination incohérente | 11 |
| A-12 | Validation E2E trop permissive pour l’état final | Anomalies non détectées | 12 |

## 4. Structure des fichiers prévue

### 4.1 Fichiers à créer

- `apps/frontend/src/hooks/useContexteRepartition.ts` — résolution centralisée du contexte RDEP.
- `apps/frontend/src/components/molecules/ContexteRepartitionRdep/ContexteRepartitionRdep.tsx` — affichage et sélection du contexte commun, si l’extraction est confirmée utile par les écrans consommateurs.
- `apps/frontend/src/lib/listes-paginees.ts` — normalisation unique des listes, si l’emplacement ne peut pas rester dans `validation.ts` sans mélanger validation et transport.
- Tests unitaires ciblés associés à ces fichiers, avec en-tête AGPL v3.

La création de chaque fichier doit être justifiée par la duplication constatée ; ne pas créer une couche vide ou un simple alias.

### 4.2 Fichiers à modifier

**Frontend — authentification et transport**

- `apps/frontend/src/lib/amorcage.ts`
- `apps/frontend/src/lib/api.ts`
- `apps/frontend/src/lib/queryClient.ts`
- `apps/frontend/src/lib/validation.ts`
- `apps/frontend/src/stores/userStore.ts`
- `apps/frontend/src/stores/types.ts`
- `apps/frontend/src/app/providers.tsx`
- `apps/frontend/src/app/guards/GuestGuard.tsx`
- `apps/frontend/src/app/guards/ProtectedRoute.tsx`
- `apps/frontend/src/pages/auth/LoginPage.tsx`
- `apps/frontend/src/main.tsx`

**Frontend — contrats et écrans**

- `packages/contracts/src/common.ts`
- `packages/contracts/src/profil.ts`
- `apps/frontend/src/pages/dashboard/useDashboardVersions.ts`
- `apps/frontend/src/lib/direction.api.ts`
- `apps/frontend/src/lib/publication.api.ts`
- `apps/frontend/src/lib/repartition.api.ts`
- `apps/frontend/src/components/molecules/ReferentielManager/ReferentielManager.tsx`
- `apps/frontend/src/app/pages/referentiels/ReferentielsAdminPage.tsx`
- `apps/frontend/src/app/pages/audit/AuditAdminPage.tsx`
- `apps/frontend/src/app/pages/audit/JournalAuditTable.tsx`
- `apps/frontend/src/app/pages/utilisateurs/FormulaireUtilisateur.tsx`
- `apps/frontend/src/pages/profile/useProfil.ts`
- `apps/frontend/src/pages/profile/ProfilePage.tsx`
- `apps/frontend/src/pages/profile/profil.api.ts`
- `apps/frontend/src/stores/versionStore.ts`
- `apps/frontend/src/hooks/useVersion.ts`
- `apps/frontend/src/pages/SelecteurVersion.tsx`
- Les cinq écrans RDEP sous `apps/frontend/src/app/pages/` et leurs homologues sous `apps/frontend/src/pages/`, après vérification de la structure réelle.

**Backend — référentiels**

- `apps/backend/src/modules/common/rbac/filtre-departement.util.ts`
- `apps/backend/src/modules/referentiels/departement/departement.service.ts`
- `apps/backend/src/modules/users/users.service.ts`

**Données, tests et recette**

- `packages/db/prisma/seed.ts`
- `apps/frontend/e2e/recette-metier.spec.ts`
- Les fichiers de tests unitaires et d’intégration directement concernés.
- `docs/openapi.yaml` uniquement si une route ou un contrat d’endpoint change ; régénérer via la commande CI officielle.

## 5. Tâches d’exécution

Chaque tâche suit le cycle TDD : écrire le test qui échoue, implémenter le correctif minimal, refactorer, puis exécuter les tests ciblés. Les commandes exactes de ce dépôt sont à confirmer depuis les `package.json` des workspaces avant exécution ; ne pas inventer de noms de scripts.

---

### Tâche 1 — Initialiser la session avant toute requête métier

**Fichiers**

- `apps/frontend/src/stores/types.ts`
- `apps/frontend/src/stores/userStore.ts`
- `apps/frontend/src/lib/amorcage.ts`
- `apps/frontend/src/app/providers.tsx`
- `apps/frontend/src/app/guards/ProtectedRoute.tsx`
- `apps/frontend/src/lib/api.ts`
- Tests du store, de l’amorçage et du client HTTP.

**Changement minimal**

1. Introduire un état de session discriminant, par exemple `initialisation | authentifie | anonyme`.
2. Ajouter une opération unique de restauration de session :
   - tenter un refresh via le cookie `HttpOnly` ;
   - conserver l’access token uniquement en mémoire ;
   - passer à `authentifie` si la session est restaurée ;
   - passer à `anonyme` si aucun refresh valide n’existe ;
   - terminer exactement une fois, même si plusieurs requêtes observent l’initialisation.
3. Faire dépendre `ProtectedRoute` de la résolution de cet état.
4. Désactiver les requêtes métier pendant `initialisation` au lieu de les laisser partir et de recevoir `401`.
5. Ne jamais stocker l’access token dans `localStorage` (GG-17).

**Tests**

- Étant donné une application fraîche avec cookie refresh valide, quand l’amorçage démarre, alors aucune requête métier n’est envoyée avant la fin du refresh.
- Étant donné aucun cookie refresh, quand l’amorçage se termine, alors l’utilisateur est anonyme et la page de connexion est affichée.
- Étant donné plusieurs observers de l’état d’initialisation, quand le refresh réussit, alors une seule restoration est exécutée et tous observent le même état final.
- Étant donné un refresh invalide, quand il échoue, alors la session passe à `anonyme` sans boucle.

**Critère d’acceptation**

- Plus aucun `401` métier initial dans la campagne après authentification.
- Aucun écran protégé ne décide de son rendu avant la résolution de la session.

---

### Tâche 2 — Borner les refreshs et les retries

**Fichiers**

- `apps/frontend/src/lib/api.ts`
- `apps/frontend/src/lib/queryClient.ts`
- `apps/frontend/src/lib/api.test.ts`
- Tests de configuration du QueryClient.

**Changement minimal**

1. Introduire une promesse unique de refresh en cours pour regrouper les requêtes concurrentes.
2. Après un refresh réussi, rejouer une seule fois la requête originale.
3. Après un refresh infructueux, purger la session une seule fois et ne plus rejouer.
4. Configurer la politique TanStack Query :
   - pas de retry pour `400`, `401`, `403`, `404`, `409` ;
   - retry borné pour `429` et `5xx` ;
   - aucune boucle de refresh déclenchée par le retry global.

**Tests**

- Un `401` déclenche au maximum un refresh et un rejeu.
- Deux requêtes concurrentes en `401` partagent le même refresh.
- Un `401` persistant ne déclenche pas de boucle.
- Un `400`, `403`, `404` ou `409` n’est pas rejoué.
- Un `500` est rejoué au plus le nombre de fois autorisé.

**Critère d’acceptation**

- Le nombre de refresh observés est au plus un par vague de requêtes concurrentes.
- Aucun compteur de refresh ne croît pendant une consultation d’écran.

---

### Tâche 3 — Normaliser les listes paginées à la frontière

**Fichiers**

- `packages/contracts/src/common.ts`
- `apps/frontend/src/lib/validation.ts`
- `apps/frontend/src/lib/api.ts`
- `apps/frontend/src/lib/listes-paginees.ts` s’il est réellement nécessaire.
- `apps/frontend/src/lib/validation.test.ts`
- `apps/frontend/src/lib/api.test.ts`

**Changement minimal**

1. Définir dans `@takt/contracts` un schéma générique de contenu paginé (`items` + `meta`) si cette forme doit être partagée.
2. Définir un helper unique acceptant `T[]` et `{ items, meta }`.
3. Retourner toujours `{ items, meta }` au frontend.
4. Donner la priorité à `data.meta` si les deux niveaux de méta sont présents.
5. Valider chaque item avec le schéma Zod fourni ; ne pas utiliser `any` ni une validation implicite.

**Tests**

- Un tableau simple est normalisé avec une méta par défaut ou externe.
- `{ items, meta }` est normalisé sans erreur.
- `data.meta` prévaut sur la méta externe.
- Un item invalide produit une erreur API contrôlée.
- Les schémas Zod sont exportés depuis le package partagé lorsque d’autres packages les consomment.

**Critère d’acceptation**

- Aucune erreur `VALIDATION_ERROR` causée par la seule présence de `data.items`.
- Une seule implémentation de normalisation est utilisée par les listes.

---

### Tâche 4 — Corriger le dashboard et les consommateurs des listes

**Fichiers**

- `apps/frontend/src/pages/dashboard/useDashboardVersions.ts`
- `apps/frontend/src/lib/direction.api.ts`
- `apps/frontend/src/lib/publication.api.ts`
- `apps/frontend/src/lib/repartition.api.ts`
- `apps/frontend/src/components/molecules/ReferentielManager/ReferentielManager.tsx`
- `apps/frontend/src/app/pages/audit/AuditAdminPage.tsx`
- `apps/frontend/src/app/pages/utilisateurs/FormulaireUtilisateur.tsx`
- Tests ciblés de ces modules.

**Changement minimal**

1. Valider le dashboard comme enveloppe contenant `zVersionListe`, puis normaliser `data`.
2. Migrer les appels paginés vers le helper de la tâche 3.
3. Dans l’audit, utiliser `resultat.items` et `resultat.meta` après dé-enveloppement, au lieu d’accéder à `data.data` et `data.meta`.
4. Ne pas modifier les formats de réponse backend dans cette tâche.

**Tests**

- Le dashboard reçoit une enveloppe valide et restitue les versions.
- Le dashboard ne déclenche pas de retry sur une erreur de schéma irréversible.
- `ReferentielManager` affiche les items et la pagination imbriquée.
- L’audit lit les lignes et la pagination sans erreur Zod.

**Critère d’acceptation**

- Le dashboard affiche la première page ou un état vide final.
- Les cinq référentiels et l’audit atteignent un état final sans chargement perpétuel.

---

### Tâche 5 — Corriger le filtre RBAC de `Departement`

**Fichiers**

- `apps/backend/src/modules/common/rbac/filtre-departement.util.ts`
- `apps/backend/src/modules/referentiels/departement/departement.service.ts`
- `apps/backend/src/modules/users/users.service.ts`
- Tests unitaires et d’intégration associés.

**Changement minimal**

1. Ne pas appliquer un filtre `departementId` générique au modèle `Departement`.
2. Filtrer `Departement` par `id: { in: departementIds }`.
3. Conserver `departementId` pour `Utilisateur` uniquement après vérification du schéma Prisma.
4. Rendre explicite, dans l’utilitaire RBAC, le champ de portée accepté ou interdire explicitement son usage sur les modèles incompatibles.

**Tests**

- Un RDEP reçoit `200` et seulement les départements autorisés.
- Un admin reçoit tous les départements.
- Le filtre Prisma contient `id`, jamais `departementId`, pour `Departement`.
- Un utilisateur sans département ne produit pas de requête invalide.

**Critère d’acceptation**

- Zéro `PrismaClientValidationError` sur `GET /referentiels/departements`.
- Aucun changement de visibilité entre les rôles autre que la portée autorisée.

---

### Tâche 6 — Aligner la route des types d’enseignement

**Fichiers**

- `apps/frontend/src/app/pages/referentiels/ReferentielsAdminPage.tsx`
- Test ciblé de la configuration ou de l’appel réseau.

**Changement minimal**

Remplacer l’endpoint frontend `/referentiels/types-enseignement` par `/referentiels/type-enseignements`.

**Tests**

- Le frontend appelle exactement la route backend documentée.
- La requête ne reçoit pas `404`.

**Critère d’acceptation**

- L’onglet Types d’enseignement affiche ses données, son état vide ou une erreur métier explicite.

---

### Tâche 7 — Rendre le profil dépendant d’une session authentifiée

**Fichiers**

- `apps/frontend/src/pages/profile/useProfil.ts`
- `apps/frontend/src/pages/profile/ProfilePage.tsx`
- `apps/frontend/src/pages/profile/profil.api.ts`
- `packages/contracts/src/profil.ts`
- `apps/backend/src/modules/users/users.service.ts`
- Tests du hook, de la page et du contrat.

**Changement minimal**

1. Conditionner la requête profil à l’état `authentifie`.
2. Vérifier l’endpoint réel `GET /users/me` et son schéma de réponse.
3. Aligner le contrat Zod partagé et la projection backend sans rendre optionnels des champs métier non documentés.
4. Conserver quatre états UI distincts : vide si applicable, chargement, erreur et succès.

**Tests**

- Le hook ne lance pas `GET /users/me` pendant l’initialisation ou pour une session anonyme.
- Une réponse conforme produit un profil complet.
- Une réponse non conforme produit une erreur applicative contrôlée.
- L’erreur peut être rechargée via l’action prévue.

**Critère d’acceptation**

- `/profile` aboutit à un état succès ou erreur pour chacun des quatre rôles.

---

### Tâche 8 — Corriger les états réels de l’audit

**Fichiers**

- `apps/frontend/src/app/pages/audit/AuditAdminPage.tsx`
- `apps/frontend/src/app/pages/audit/JournalAuditTable.tsx`
- `apps/frontend/src/app/pages/audit/FiltresAudit.tsx`
- Tests de page et de table.

**Changement minimal**

1. Calculer l’état de la requête dans `AuditAdminPage`.
2. Transmettre cet état à `JournalAuditTable` au lieu de forcer `etat="chargement"`.
3. Distinguer chargement initial, rafraîchissement avec données, erreur initiale, erreur de rafraîchissement, vide et succès.
4. Conserver les données déjà reçues lors d’un échec de rafraîchissement, si le design existant le permet.

**Tests**

- La table ne force jamais l’état chargement après réception des données.
- Une liste vide affiche l’état vide.
- Une erreur initiale affiche une erreur finale.
- Une pagination correcte est affichée avec les lignes.

**Critère d’acceptation**

- `/admin/audit` ne reste jamais sur un squelette de chargement après stabilisation.

---

### Tâche 9 — Réparer et compléter le seed de recette

**Fichiers**

- `packages/db/prisma/seed.ts`
- Test d’intégration ou test de seed dans `packages/db/`.
- Scripts de recette, uniquement si nécessaire pour leur invocation.

**Changement minimal**

1. Réparer d’abord la syntaxe du fichier : les séquences littérales `\n` et fragments concaténés observés dans `packages/db/prisma/seed.ts` doivent produire un fichier TypeScript exécutable.
2. Vérifier le typage et l’exécution du seed avant toute donnée RDEP.
3. Créer une version `initial` idempotente, rattachée à une année et un semestre cohérents.
4. Utiliser `upsert` ou une clé métier stable.
5. Conserver le refus d’exécution en `NODE_ENV=production`.
6. Ne pas supprimer de données de démonstration utile au reste de la recette.

**Tests**

- Le seed passe la vérification syntaxique et de type.
- Le seed exécuté deux fois conserve une seule version `initial` de démonstration.
- La version est associée à un semestre et une année existants.
- Le seed refuse de s’exécuter en production.

**Critère d’acceptation**

- La base de test contient une version `initial` exploitable par le RDEP après le seed.

---

### Tâche 10 — Initialiser le contexte RDEP de façon centrale

**Fichiers**

- `apps/frontend/src/hooks/useContexteRepartition.ts`
- `apps/frontend/src/stores/versionStore.ts`
- `apps/frontend/src/hooks/useVersion.ts`
- `apps/frontend/src/pages/SelecteurVersion.tsx`
- `apps/frontend/src/components/molecules/ContexteRepartitionRdep/ContexteRepartitionRdep.tsx`
- Les cinq écrans RDEP réellement concernés.
- Tests unitaires des hooks/components et E2E RDEP.

**Changement minimal**

1. Définir un type de contexte complet : version, semestre, département et état du workflow.
2. Résoudre la version via l’endpoint et le schéma réels ; le hook actuel attend un résumé qui peut ne pas refléter la réponse complète de `GET /versions/:id`.
3. Déduire le département depuis la session RDEP et la portée autorisée.
4. Publier le contexte seulement lorsqu’il est complet ; interdire les contextes partiels.
5. Réutiliser le hook et, si pertinent, le composant de contexte dans les cinq écrans.
6. Afficher un sélecteur de version commun ; ne pas permettre de choisir un département hors périmètre.
7. Conserver « Contexte manquant » uniquement comme état d’absence réelle de données, et non comme état permanent causé par un seed incomplet.

**Tests**

- Avec le seed corrigé, le contexte RDEP contient une version et un semestre.
- Un changement de version met à jour le contexte sans garde obsolète.
- Un RDEP sans département ne publie pas de contexte partiel.
- Un département hors périmètre n’est pas proposé.
- Les cinq écrans partagent le même contexte et atteignent un état métier final.

**Critère d’acceptation**

- Les cinq écrans RDEP sont utilisables avec le seed corrigé.
- Un seul couple version/département est actif simultanément.

---

### Tâche 11 — Aligner `GuestGuard` et la destination post-connexion

**Fichiers**

- `apps/frontend/src/app/guards/GuestGuard.tsx`
- `apps/frontend/src/pages/auth/LoginPage.tsx`
- `apps/frontend/src/app/routes.ts`
- Tests des guards et de la connexion.

**Changement minimal**

1. Conserver `LoginPage` sur la base de `REDIRECTION_PAR_DEFAUT[session.role]`.
2. Modifier `GuestGuard` pour envoyer un utilisateur déjà authentifié vers la même destination par rôle.
3. Ne pas créer de seconde table de destinations.

**Tests**

- Un admin connecté visitant login est redirigé vers `/admin/users`.
- Chaque rôle est redirigé vers sa destination par défaut.
- Un utilisateur anonyme reste sur login.

**Critère d’acceptation**

- Une seule source de vérité pour les destinations par rôle.

---

### Tâche 12 — Renforcer la recette E2E des états finaux

**Fichiers**

- `apps/frontend/e2e/recette-metier.spec.ts`
- Tests E2E spécifiques si la matrice nécessite des fixtures dédiées.

**Changement minimal**

1. Ne pas considérer `networkidle` comme preuve d’un état final.
2. Attendre une condition observable : titre, tableau, état vide, erreur ou contexte valide.
3. Vérifier l’absence de `401` initial et de chargement résiduel.
4. Conserver les 116 visites de référence, y compris les routes interdites.
5. Faire échouer le test si un écran attend une version `initial` mais affiche seulement « Contexte manquant ».
6. Ajouter une assertion isolée pour `EC-GES-12` : titre visible et état final.

**Tests**

- La matrice 29 × 4 conserve 116 visites.
- Une erreur réseau `4xx/5xx` inattendue échoue le parcours.
- Un chargement perpétuel échoue le parcours.
- Le parcours RDEP exige un contexte initialisé.

**Critère d’acceptation**

- La campagne finale ne peut plus valider un écran resté en chargement.

## 6. Ordre d’exécution et points de contrôle

1. **Tâches 1–2 — Auth et retry.** Socle de toutes les requêtes.
2. **Tâches 3–4 — Contrat API et consommateurs.** Débloque dashboard, référentiels et audit.
3. **Tâches 5–6 — Référentiels backend.** Isoler les erreurs Prisma et la route incorrecte.
4. **Tâches 7–8 — Profil et audit.** Garantir les états finaux.
5. **Tâches 9–10 — Seed et contexte RDEP.** Débloquer les cinq écrans RDEP.
6. **Tâche 11 — Redirections.** Cohérence de navigation.
7. **Tâche 12 — E2E renforcé.** Recette finale.

Chaque tâche doit être mergée ou revue indépendamment. Ne pas commencer la tâche 10 avant que les tâches 1 et 9 soient validées.

## 7. Commandes de validation

Avant exécution, confirmer les noms de scripts dans les manifests des workspaces. Les commandes de référence attendues sont :

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @takt/backend db:generate
pnpm --filter @takt/backend test:integration
pnpm --filter @takt/frontend test:e2e -- e2e/recette-metier.spec.ts
```

Si un filtre de package diffère, utiliser la commande réelle exposée par le `package.json` et consigner la commande exacte dans le rapport de la tâche.

Si un endpoint est modifié ou si son schéma OpenAPI change :

```bash
pnpm check-openapi
```

Si le schéma Prisma change, générer une migration et son `down.sql`, puis exécuter la vérification Prisma prévue par le projet. Aucun changement de schéma n’est requis a priori par ce plan.

## 8. Critères de sortie globaux

La campagne de correction est terminée lorsque :

- les 116 visites sont réalisées ;
- aucun `401` initial ne subsiste ;
- aucun écran reste en chargement à la stabilisation ;
- `/profile` fonctionne pour les quatre rôles ;
- `/admin/audit` affiche ses lignes, son vide ou une erreur explicite ;
- les cinq référentiels ne produisent ni `404` ni erreur Prisma ;
- le dashboard affiche ses versions ou un état final ;
- les cinq écrans RDEP disposent d’un contexte valide en recette ;
- `EC-GES-12` est validé isolément ;
- les routes interdites redirigent vers l’écran par défaut du rôle ;
- lint, typecheck, tests unitaires, intégration et E2E sont verts ;
- aucun `any` non justifié, secret ou nouvelle dépendance runtime n’est introduit ;
- aucun fichier hors périmètre déclaré n’est modifié.

## 9. Garde-fous

- GG-01 : en-tête AGPL v3 sur chaque nouveau fichier source.
- GG-02 : aucune nouvelle dépendance runtime.
- GG-03 : interface, messages, commentaires et documentation en français.
- GG-04 : TypeScript strict, aucun `any` sans `// any-justify:`.
- GG-05 : validation Zod partagée à chaque frontière externe.
- GG-06 : enveloppe `{ data, error, meta }` et catalogue d’erreurs inchangé.
- GG-07 : aucune mutation métier ajoutée par ce plan ; si une mutation est finalement nécessaire, elle exige une écriture `JournalAudit`.
- GG-10 et GG-16 : aucune connexion base de données dans le worker ; aucun import Prisma côté frontend.
- GG-12 : branches `feat/TAKT-Lxx-nn-<kebab-slug>`, un push par ticket, commits Conventional Commits en français.
- GG-13 : toute modification hors des fichiers listés doit être signalée et justifiée avant écriture.
- GG-14 : aucun test neutralisé ou supprimé pour faire passer la CI.
- GG-17 : access token en mémoire, refresh token uniquement en cookie `HttpOnly; Secure; SameSite=Strict`.

## 10. Hors périmètre

- refonte visuelle ou fonctionnelle des 29 écrans ;
- nouvelle fonctionnalité métier ;
- nouvelle architecture RBAC au-delà du correctif `Departement` ;
- modification du solveur CP-SAT ;
- réécriture du système d’audit backend ;
- mutations métier pendant la campagne de correction ;
- changement de modèle Prisma non rendu nécessaire par le seed ;
- ajout de dépendance runtime ;
- modification manuelle d’artefacts générés sous `dist/`.

## 11. Stratégie de révisions

Découpage recommandé en unités de revue :

1. `fix(auth): initialiser la session avant les requêtes métier`
2. `fix(api): normaliser les réponses de listes paginées`
3. `fix(referentiels): corriger le filtre RBAC et la route des types`
4. `fix(ui): finaliser les états de chargement du profil et de l’audit`
5. `feat(recette): initialiser le contexte de répartition RDEP`

La tâche 2 peut être incluse dans la première unité si le découpage de branche l’exige. La tâche RDEP reste dépendante du correctif auth et du seed.
