# Rapport d’audit Playwright exhaustif — TAKT

Date : 11/12/2026
Périmètre : frontend TAKT, 29 écrans, 4 rôles
Environnement : Chromium 1255 / Playwright 1.65.1, frontend Vite `127.0.0.1:5173`, API NestJS `127.0.0.1:3000`, PostgreSQL 16

## 1. Résumé exécutif

L’audit a parcouru les **29 écrans réels** définis dans `apps/frontend/src/app/routes.ts` : l’écran public de connexion, puis les 28 écrans protégés pour les **4 rôles**, soit 112 combinaisons écran/rôle authentifiées. Chaque route a été visitée avec une session réelle, y compris les accès interdits, afin de vérifier les redirections RBAC.

Résultats principaux :

- **36 accès autorisés** sont rendus avec un titre `h1` et une capture.
- **76 accès interdits** sont correctement redirigés vers l’écran par défaut du rôle.
- Les 4 redirections post-connexion sont conformes.
- Les sidebars sont filtrées selon les rôles.
- Les états vides métier sont explicites.
- Le thème Ramadan est persistant après rechargement.
- La déconnexion redirige correctement vers `/login`.
- Le mauvais mot de passe produit l’erreur française « Identifiants incorrects. ».
- **4 anomalies applicatives** ont été reproduites : une API notifications indisponible, des sélecteurs sans nom accessible, une documentation qui annonce 26 écrans au lieu de 29 et un `401` de rafraîchissement exposé dans la console.
- **1 anomalie mineure de diagnostic** a été observée : le `401` de rafraîchissement sur `/login` apparaît dans la console navigateur.

Aucune exception JavaScript non capturée ni page blanche n’a été observée sur les écrans autorisés.

## 2. Matrice de couverture

| Rôle | Connexion → destination attendue | Écrans autorisés | Accès interdits vérifiés | Sidebar |
|---|---|---:|---:|---:|
| `admin` | `/admin/users` | 8 | 20 | 8 entrées |
| `gest` | `/ges/init` | 14 | 14 | 14 entrées |
| `rdep` | `/rdep/allocation` | 7 | 21 | 7 entrées |
| `dir` | `/dir/scenario` | 7 | 21 | 7 entrées |

Écrans transversaux vérifiés : `EC-COM-01` à `EC-COM-03`.
Écrans admin : `EC-ADM-01` à `EC-ADM-04`.
Écrans gestionnaire : `EC-GES-01` à `EC-GES-12`.
Écrans RDEP : `EC-RDEP-01` à `EC-RDEP-05`.
Écrans direction : `EC-DIR-01` à `EC-DIR-05`.


## 3. Anomalies

### ANO-001 — P1 : endpoint notifications indisponible

- **Rôles concernés** : tous.
- **Écrans** : `EC-COM-02` — Tableau de bord.
- **Observation** : à chaque connexion et à chaque affichage du tableau de bord, le frontend appelle `GET /api/v1/notifications?page=1&pageSize=20` et reçoit `404 Not Found`.
- **Impact utilisateur** : le compteur et la cloche de notifications ne peuvent pas fonctionner ; une erreur 404 est journalisée dans la console sur les 4 rôles.
- **Preuve** : réponse réseau répétée dans les 4 sessions ; capture `admin-EC-COM-02.png`.
- **Cause probable confirmée dans le code** : `NotificationsController` est déclaré dans `providers` et non dans `controllers` dans `apps/backend/src/modules/notifications/notifications.module.ts:31-42`. NestJS n’enregistre donc aucune route HTTP, malgré le décorateur `@Controller('notifications')`.
- **Recommandation** : déplacer `NotificationsController` de `providers` vers `controllers`, puis ajouter un test d’intégration `GET /api/v1/notifications` authentifié et vérifier que la réponse respecte l’enveloppe `{ data, error, meta }`.

### ANO-002 — P1 : sélecteurs sans nom accessible

- **Rôles concernés** : tous.
- **Écrans** :
  - `EC-COM-02` : `#select-delai-rafraichissement` ;
  - `EC-GES-01` : sélecteur `.max-w-xs`.
- **Observation** : axe-core signale `select-name` avec impact `critical`. Le contrôle a un label visuellement vide ou non associé à un texte exploitable.
- **Impact utilisateur** : les lecteurs d’écran annoncent un champ « combobox » sans nom, ce qui rend le contrôle non identifiable.
- **Preuve** : violation axe-core reproduite sur chaque rôle pour `EC-COM-02` et sur `admin`/`gest` pour `EC-GES-01`.
- **Cause probable** : `Select.tsx` génère un `<label>` à partir de `label`; le tableau de bord fournit `label=""` au sélecteur de délai. L’autre cas nécessite une revue du composant appelant de `EC-GES-01`.
- **Recommandation** : fournir un libellé textuel accessible, par exemple « Délai de rafraîchissement automatique », et associer le libellé au `select` via `htmlFor`/`id`. Ajouter un test axe bloquant sur chaque écran.

### ANO-003 — P2 : décompte documentaire des écrans incohérent — **CORRIGÉ**

- **Observation initiale** : les règles projet et le backlog annonçaient **26 écrans**, tandis que la table de routes implémentée contenait **29 écrans** : 3 transversaux + 4 admin + 12 gestionnaire + 5 RDEP + 5 direction.
- **Impact initial** : les critères de complétude, la recette et les estimations pouvaient omettre trois écrans.
- **Preuve initiale** : `apps/frontend/src/app/routes.ts:38-41` déclarait 29 ; `docs/BACKLOG_TAKT.md` et `.cline/rules/frontend.md` mentionnaient 26.
- **Correction (TAKT-L14-19)** : le canon est désormais **29 écrans** (3 transversaux + 26 par rôle). La décision D3/D4 est explicitement supersédée dans `docs/BACKLOG_TAKT.md`. Le contrôle `docs/tools/verifier_coherence.py` compare désormais les ensembles `EC-*` de `UI_ARBORESCENCE.md`, `UI_WIREFRAMES.md`, `UI_FRONTEND_SPECS.md` et `routes.ts`, vérifie les catégories 3 + 4 + 12 + 5 + 5 et bloque la CI en cas de divergence.

### ANO-004 — P3 : 401 attendu de rafraîchissement exposé dans la console

- **Écrans** : `EC-COM-01` et début de chaque session authentifiée.
- **Observation** : `POST /api/v1/auth/refresh` retourne `401` lorsqu’aucun cookie valide n’existe. Le frontend traite correctement l’absence de session, mais le navigateur journalise « Failed to load resource … 401 » dans la console.
- **Impact** : bruit de console, susceptible de masquer de vraies erreurs ou de faire échouer un contrôle strict de console.
- **Recommandation** : éviter l’appel de rafraîchissement quand aucun cookie de session n’est présent, ou documenter explicitement ce 401 attendu dans la stratégie de test console.


## 4. Anomalies fonctionnelles non reproduites

Les parcours de lecture et les états visibles sont cohérents :

- `EC-GES-11` affiche correctement « Aucune version publiée disponible pour l’export. ».
- `EC-RDEP-04` affiche « Aucune revalidation requise ».
- `EC-RDEP-05` affiche « Aucune donnée à consulter ».
- Les autres écrans métier affichent un `h1` explicite et un contenu non vide.
- La route inconnue affiche « Page introuvable (404) » et propose un retour au tableau de bord.

Limite : les mutations irréversibles (publication, archivage, rejet, suppression, export réel) n’ont pas été déclenchées afin de préserver un état de démonstration cohérent. La validation fonctionnelle de ces actions doit être couverte par les tests E2E métier existants ou par une recette dédiée avec jeu de données jetable.

## 5. Accessibilité et UX

Points conformes :

- aucun élément `<img>` sans alternative dans les écrans inspectés ;
- aucun `<div>`/`<span>` avec gestionnaire de clic utilisé comme action ;
- hiérarchie de titres `h1` présente sur chaque écran autorisé ;
- labels associés sur les champs inspectés de connexion ;
- états dynamiques `:role="alert"` présents sur les erreurs et états vides ;
- navigation clavier possible dans la sidebar, le sélecteur de thème et la déconnexion ;
- thème Ramadan persisté dans `localStorage` sous `takt-theme` ;
- aucune violation axe-core sur les 34 accès autorisés autres que `EC-COM-02` et `EC-GES-01`.

Points à renforcer :

- nom accessible des sélecteurs (ANO-002) ;
- distinguer les codes d’état bruts (`initial`, `brouillon`, `genere`, etc.) par des libellés français dans le tableau de bord ;
- vérifier au clavier la fermeture des modales, la déplacement dans la grille EDT et les actions alternatives au glisser-déposer.

## 6. Méthode et reproductibilité

1. migrations Prisma : `prisma migrate deploy` — aucune migration en attente ;
2. seed idempotent : 4 comptes créés/mis à jour ;
3. démarrage backend et frontend ;
4. Playwright : 29 écrans visités, dont 28 × 4 combinaisons authentifiées (112) ;
5. collecte : URL finale, `h1`, alertes, console, erreurs de page, réponses API `4xx/5xx`, structure des titres, landmarks, champs, sidebars, violations axe-core et captures ;
6. tests complémentaires : mauvais identifiants, thème/rechargement, ordre de tabulation, déconnexion, route 404.

Captures et données brutes : répertoire temporaire `/tmp/takt-audit/results` (113 captures) et `/tmp/takt-audit/audit-results.json`. Les artefacts n’ont pas été versionnés afin de ne pas polluer le dépôt avec des fichiers générés.

Contrainte d’environnement : le serveur Playwright MCP attendait Firefox 1586, absent et non téléchargeable pendant la session. Le MCP a donc été engagé pour l’ouverture et l’inspection, puis la matrice a été exécutée avec le runtime Playwright local 1.65.1 et Chromium 1255 déjà installé. Le protocole et les résultats collectés sont équivalents ; ce point doit être pris en compte pour reproduire exactement l’environnement MCP.

## 7. Vérification après corrections — TAKT-L14-18

Date de contre-vérification : 12/12/2026.

La campagne exhaustive a été rejouée après les corrections de `TAKT-L14-18` avec le même périmètre : 29 écrans, 4 rôles, soit **112 combinaisons écran/rôle authentifiées**.

Résultats réels :

- **36 accès autorisés** rendus et **76 accès interdits** correctement redirigés vers l’écran par défaut du rôle ;
- **0 violation axe-core** sur les 112 combinaisons ;
- **0 réponse API `4xx/5xx`** observée pendant la campagne ;
- **0 erreur console** et **0 exception JavaScript** ;
- **0 appel à `POST /api/v1/auth/refresh`** au chargement de l’écran public de connexion ;
- le seul `401` du scénario de mauvais identifiants est celui attendu de `POST /api/v1/auth/login` ;
- l’endpoint `GET /api/v1/notifications?page=1&pageSize=20` répond correctement et alimente le tableau de bord ;
- les sélecteurs de `EC-COM-02` et `EC-GES-01` disposent désormais d’un nom accessible.

Anomalies applicatives ANO-001, ANO-002, ANO-003 et ANO-004 : **corrigées et vérifiées**. Le canon documentaire de 29 écrans est verrouillé par le contrôle de non-divergence de `TAKT-L14-19`.

Preuves de contre-vérification : `/tmp/takt-audit/audit-results.json`, `/tmp/takt-audit/results/` (113 captures) et `/tmp/takt-audit/refresh-initial.cjs` (contrôle figé du refresh initial).
