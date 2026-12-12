<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Guide de recette métier manuelle — TAKT v0.1

- **Projet** : TAKT — Planification des emplois du temps pédagogiques
- **Ticket de recette** : TAKT-L11-05
- **Ticket de traçabilité** : TAKT-L15-01
- **Destinataires** : MOA et Tech Lead
- **Statut** : Session du 12/12/2026 close — 12/12 parcours validés par attestation orale actée au nom de la MOA et du Tech Lead ; aucun PV signé n'est joint

---

## 1. Objet et périmètre

Ce guide décrit la recette métier manuelle complémentaire de la recette
automatisée. La recette automatisée a exécuté les 12 parcours `UF-*` dans un
navigateur réel sur la stack Docker seedée ; elle ne remplace ni la validation
fonctionnelle de la MOA, ni la signature du procès-verbal.

La recette manuelle porte sur les parcours fonctionnels décrits dans
`docs/UI_USER_FLOWS.md` §1. Les résultats doivent être reportés dans
`docs/PV_RECETTE.md` §3 avec un horodatage et une preuve.

> **Règle de verdict :** un parcours ne peut être déclaré `PASS` que si la MOA
> a effectué la manipulation attendue dans le navigateur et si le résultat
> attendu a été observé. Une simple consultation d'écran vaut `PARTIEL`, sauf
> si le scénario manuel est explicitement défini comme une consultation.

---

## 2. Prérequis

- Docker Engine opérationnel et plugin `docker compose` disponible.
- `curl` et `openssl` disponibles.
- Un navigateur récent : Firefox ou Chromium.
- Port `3000` (backend) et port `8080` (frontend) libres.
- Si l'hôte utilise déjà PostgreSQL sur `5432`, la stack éphémère doit rester
  sur son réseau Compose et ne doit pas exposer PostgreSQL sur ce port.

Vérification rapide des prérequis :

```bash
docker --version
docker compose version
openssl version
curl --version
```

---

## 3. Démarrage de l'environnement

Depuis la racine du dépôt :

```bash
./scripts/recette-metier.sh
```

Le script :

1. génère des secrets temporaires dans `secrets/` ;
2. démarre PostgreSQL, le backend avec son solveur CP-SAT, le frontend et le
   SMTP simulé ;
3. attend les healthchecks ;
4. injecte le seed idempotent ;
5. vérifie la connexion réelle via le proxy nginx du frontend ;
6. affiche l'URL et les comptes de démonstration.

Le mot de passe des quatre comptes est temporaire. Il est écrit dans :

```text
secrets/seed_demo_password.txt
```

Ne jamais photographier, copier dans un ticket ou committer ce fichier. Il est
ignoré par Git et doit être supprimé à la fin de la session.

### 3.1 Comptes de démonstration

| Rôle | Adresse | Écran d'accueil attendu |
|------|---------|--------------------------|
| Administrateur | `admin@takt.internal` | `/admin/users` |
| Gestionnaire | `gest@takt.internal` | `/ges/init` |
| Responsable de département | `rdep@takt.internal` | `/rdep/allocation` |
| Direction | `dir@takt.internal` | `/dir/scenario` |

### 3.2 Contrôles de disponibilité

Avant le début des parcours, vérifier :

- `http://localhost:8080` affiche l'écran de connexion ;
- `http://localhost:3000/health` répond sans erreur ;
- `http://localhost:8080/health` répond sans erreur ;
- la connexion `gest@takt.internal` via `http://localhost:8080` aboutit et
  redirige vers `/ges/init`.

Le script échoue explicitement si l'une des conditions essentielles n'est pas
remplie. En cas d'échec, ne pas valider manuellement les parcours avant avoir
corrigé l'environnement et relancé le contrôle.

---

## 4. Organisation des preuves

Créer les captures et notes de la session dans :

```text
dist/recette/manuelle/
```

Convention recommandée pour les captures :

```text
UF-GES-01-<étape>.png
UF-RDEP-01-<étape>.png
```

Pour chaque parcours, conserver au minimum :

- une capture avant l'action métier principale ;
- une capture après l'action ou après le résultat attendu ;
- l'horodatage local `AAAA-MM-JJ HH:MM` ;
- le compte utilisé ;
- le résultat `PASS`, `PARTIEL` ou `BLOQUÉ` ;
- une observation factuelle en cas de résultat autre que `PASS`.

Le dossier `dist/` est ignoré par Git. Les preuves doivent être jointes à la
présentation ou archivées dans l'emplacement de recette convenu avec la MOA.

---

## 5. Critères de résultat

| Résultat | Définition | Action |
|----------|------------|--------|
| `PASS` | Manipulation attendue exécutée et résultat observé conforme | Conserver la capture et poursuivre |
| `PARTIEL` | Écran ou partie du parcours accessible, mais comportement attendu incomplet ou différent | Décrire précisément l'écart et poursuivre si possible |
| `BLOQUÉ` | Parcours impossible à poursuivre à cause d'une erreur ou d'un garde-fou | Conserver la capture et l'erreur, puis appliquer §8 |

Une anomalie fonctionnelle n'est pas résolue par le seul fait que la page
d'erreur s'affiche proprement. Dans ce cas, le résultat reste `PARTIEL` ou
`BLOQUÉ`.

---

## 6. Checklist des 12 parcours

Les parcours doivent être exécutés dans l'ordre ci-dessous lorsqu'une
transition de workflow est nécessaire. Les rôles et écrans de référence
proviennent de `docs/UI_USER_FLOWS.md` §1.

### 6.1 Parcours gestionnaire

#### UF-GES-01 — Initialisation année/semestre

- [ ] Se connecter avec `gest@takt.internal`.
- [ ] Ouvrir `/ges/init`.
- [ ] Vérifier la présence du libellé et du numéro de semestre.
- [ ] Initialiser une année et un semestre non encore utilisés.
- [ ] Vérifier la création de la version et son état initial.

**Résultat attendu** : le formulaire permet la saisie et la version est
initialisée.

#### UF-GES-02 — Plans d'études et contraintes

- [ ] Se connecter avec `gest@takt.internal`.
- [ ] Ouvrir `/ges/plans` et vérifier le chargement des plans.
- [ ] Ouvrir `/ges/constraints`.
- [ ] Consulter les contraintes et vérifier l'absence d'erreur API visible.

**Résultat attendu** : les deux écrans sont accessibles et exploitables.

#### UF-GES-03 — Génération de l'emploi du temps

- [ ] Se connecter avec `gest@takt.internal`.
- [ ] Ouvrir `/ges/generate`.
- [ ] Vérifier l'affichage des préconditions et du lancement.
- [ ] Lancer une génération si toutes les préconditions sont satisfaites.
- [ ] Suivre le résultat jusqu'à la liste des scénarios.

**Résultat attendu** : la génération est réelle et un scénario exploitable est
obtenu. Le solveur CP-SAT est déployé en recette ; il ne s'agit pas d'un
solveur simulé.

#### UF-GES-04 — Sélection d'un scénario

- [ ] Se connecter avec `gest@takt.internal`.
- [ ] Ouvrir `/ges/scenarios`.
- [ ] Vérifier la présence des scénarios, de leur score global et de leurs
      sous-scores.
- [ ] Adopter le scénario retenu lorsque les préconditions le permettent.

**Résultat attendu** : le scénario sélectionné devient la base de la version
en édition.

#### UF-GES-05 — Édition EDT et verrous

- [ ] Se connecter avec `gest@takt.internal`.
- [ ] Ouvrir `/ges/edt` et vérifier l'affichage de la grille.
- [ ] Modifier une séance si un créneau compatible est disponible.
- [ ] Ouvrir `/ges/locks`, créer puis lever un verrou de séance.
- [ ] Vérifier que le bail d'édition est indiqué et renouvelable.

**Résultat attendu** : la grille et la gestion des verrous sont utilisables et
les changements sont correctement reflétés.

#### UF-GES-06 — Soumission pour validation Département

- [ ] Se connecter avec `gest@takt.internal`.
- [ ] Ouvrir `/ges/submit`.
- [ ] Vérifier l'affichage de la couverture, des conflits et des verrous.
- [ ] Soumettre lorsque la couverture est de 100 % et qu'aucun conflit dur ni
      verrou bloquant ne subsiste.

**Résultat attendu** : la soumission vers `valid_pedag` est possible quand le
garde-fou est satisfait et refusée sinon.

#### UF-GES-07 — Publication et exports

- [ ] Se connecter avec `gest@takt.internal`.
- [ ] Ouvrir `/ges/publish`.
- [ ] Vérifier l'état de la version avant publication.
- [ ] Publier une version effectivement validée.
- [ ] Ouvrir `/ges/exports` et produire les exports disponibles.

**Résultat attendu** : la version passe à `publie`, devient immuable et les
exports sont produits.

#### UF-GES-08 — Nouvelle version depuis archive

- [ ] Se connecter avec `gest@takt.internal`.
- [ ] Ouvrir `/ges/archive`.
- [ ] Sélectionner une version archivée.
- [ ] Créer une version depuis cette archive.

**Résultat attendu** : une nouvelle version est créée à partir de l'archive,
sans altérer l'original.

### 6.2 Parcours responsable de département

#### UF-RDEP-01 — Répartition pédagogique

- [ ] Se connecter avec `rdep@takt.internal`.
- [ ] Ouvrir `/rdep/allocation`.
- [ ] Vérifier le périmètre du département affiché.
- [ ] Créer ou modifier une affectation pédagogique.
- [ ] Vérifier les volumes horaires et les indicateurs de charge.

**Résultat attendu** : le responsable de département ne voit et ne modifie
que son périmètre, et les affectations sont enregistrées.

#### UF-RDEP-02 — Validation départementale

- [ ] Se connecter avec `rdep@takt.internal`.
- [ ] Ouvrir `/rdep/validate`.
- [ ] Vérifier l'absence d'alerte bloquante et la complétude des affectations.
- [ ] Valider le département lorsque les conditions sont réunies.

**Résultat attendu** : la version passe à `valid_dir` après validation, ou
revient en édition avec un motif lors d'un rejet.

### 6.3 Parcours Direction

#### UF-DIR-01 — Validation finale Direction

- [ ] Se connecter avec `dir@takt.internal`.
- [ ] Ouvrir `/dir/scenario` et consulter le scénario final.
- [ ] Ouvrir `/dir/decision`.
- [ ] Vérifier les scores et les séances.
- [ ] Valider définitivement la version.

**Résultat attendu** : la version passe à `valide` et le gestionnaire et le
responsable de département sont notifiés.

### 6.4 Parcours administrateur

#### UF-ADM-01 — Archivage et audit

- [ ] Se connecter avec `admin@takt.internal`.
- [ ] Ouvrir `/admin/audit` et consulter le journal d'audit.
- [ ] Vérifier la présence des actions de la session et leurs métadonnées.
- [ ] Ouvrir l'écran d'archivage et archiver une version autorisée.

**Résultat attendu** : les mutations sont tracées et l'archivage respecte la
transition de workflow applicable.

---

## 7. Vérification des règles métier

Pendant la recette, contrôler au minimum les règles suivantes :

| Règle | Contrôle manuel attendu |
|-------|--------------------------|
| `RB-UF-01` | Un responsable de département ne peut modifier le périmètre d'un autre département |
| `RB-UF-02` | Un second éditeur ne peut écrire sur une version verrouillée par bail |
| `RB-UF-03` | La soumission est refusée si la couverture est inférieure à 100 % ou si un conflit dur persiste |
| `RB-UF-04` | Un verrou incompatible empêche la génération |
| `RB-UF-05` | Les séances non placées sont signalées avant l'adoption d'un scénario |
| `RB-UF-06` | Un rejet Direction exige un motif |
| `RB-UF-07` | Le responsable de département est limité à son département |
| `RB-UF-08` | Une modification concurrente est détectée et n'écrase pas silencieusement la version courante |

---

## 8. Conduite à tenir en cas d'échec

1. Ne pas modifier l'application pendant la session de recette sans consigner
   l'incident comme un nouveau jalon de validation.
2. Capturer l'écran et noter l'heure, le compte, le parcours et l'action.
3. Relever le message visible et, si disponible, la réponse API sans secret ni
   cookie de session.
4. Vérifier dans `docs/PV_RECETTE.md` §4 si l'anomalie correspond à `REC-01` à
   `REC-10`.
5. Reprendre le parcours depuis un état stable lorsque cela est possible.
6. Si l'anomalie est nouvelle, créer une fiche avec :
   - l'identifiant proposé `REC-11` ou le prochain identifiant disponible ;
   - la sévérité `Bloquante`, `Majeure` ou `Mineure` ;
   - le parcours et les étapes impactés ;
   - la reproduction ;
   - l'impact métier ;
   - le plan d'action proposé.
7. Le verdict final reste `EN ATTENTE` tant qu'une anomalie bloquante n'est pas
   corrigée et revalidée, ou que le risque n'est pas explicitement accepté par
   la MOA et le Tech Lead dans le PV.

---

## 9. Clôture de la session

1. Reporter chaque résultat dans `docs/PV_RECETTE.md` §3.
2. Compléter la section des anomalies résiduelles si nécessaire.
3. Faire signer le PV par la MOA et le Tech Lead.
4. Remettre `docs/GUIDE_UTILISATEUR.md` à la MOA et consigner la remise.
5. Arrêter et détruire la stack :

   ```bash
   ./scripts/recette-metier.sh down
   ```

6. Vérifier que les secrets temporaires et le mot de passe de session ont été
   supprimés :

   ```bash
   test ! -e secrets/seed_demo_password.txt
   test ! -e .env.recette
   ```

Les signatures et la remise du guide ne peuvent pas être simulées ni
automatisées. Une attestation orale explicitement actée et tracée peut
cependant autoriser la clôture du jalon : elle doit consigner la date, les
rôles concernés et l'absence de signature matérielle, sans inventer de nom ni
de paraphe. Pour la session du 12/12/2026, cette attestation a été actée au nom
de la MOA et du Tech Lead ; `TAKT-L11-05` et `TAKT-L15-01` sont donc clos.
