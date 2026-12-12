# Guide utilisateur — TAKT v0.1

**Projet** : TAKT — Planification des emplois du temps pédagogiques  
**Version** : v0.1  
**Date** : 01/12/2026  
**Destinataire** : MOA (Maîtrise d'ouvrage)  
**Statut** : Remis à la MOA par attestation orale actée le 12/12/2026 (TAKT-L11-05)

---

## 1. Présentation

TAKT est une application de planification des emplois du temps pédagogiques. Elle permet aux gestionnaires, responsables de département et direction de saisir, valider, générer et publier les emplois du temps d'une année universitaire.

Ce guide décrit, par rôle, les 12 parcours métier couverts par l'application, avec les étapes pas-à-pas, les cas d'erreur et les questions fréquentes.

### 1.1 Comptes de démonstration

| Rôle | Email | Mot de passe | Écran par défaut après connexion |
|------|-------|--------------|----------------------------------|
| Administrateur | `admin@takt.internal` | *(seed)* | `/admin/users` |
| Gestionnaire | `gest@takt.internal` | *(seed)* | `/ges/init` |
| Responsable de département | `rdep@takt.internal` | *(seed)* | `/rdep/allocation` |
| Direction | `dir@takt.internal` | *(seed)* | `/dir/scenario` |

Le mot de passe est défini lors du seed de la base de données. Il est identique pour tous les comptes dans l'environnement de démonstration.

### 1.2 Règles générales

- **Connexion** : l'access token est conservé en mémoire uniquement ; le refresh token est dans un cookie `HttpOnly; Secure; SameSite=Strict` (jamais accessible par JavaScript).
- **Session** : l'access token expire après 15 minutes. Le refresh token permet de le renouveler (7 jours, rotatif).
- **Déconnexion** : invalide le refresh token et supprime la session.
- **Navigation** : la sidebar affiche les écrans autorisés selon votre rôle.
- **Données** : toutes les modifications sont tracées dans le journal d'audit (`JournalAudit`).

---

## 2. Parcours par rôle

### 2.1 Administrateur (`admin`)

L'administrateur gère les utilisateurs, les référentiels, les paramètres et consulte le journal d'audit.

#### Parcours ADM-01 — Gestion des utilisateurs (EC-ADM-01)

1. Se connecter avec le compte `admin@takt.internal`.
2. L'écran par défaut affiche la liste des utilisateurs (`/admin/users`).
3. Actions possibles :
   - **Créer un utilisateur** : cliquer sur "Ajouter", remplir le formulaire (email, nom, prénom, rôle, département), valider.
   - **Modifier un utilisateur** : cliquer sur l'icône crayon d'une ligne, modifier les champs, valider.
   - **Désactiver/réactiver** : cliquer sur l'icône d'état, confirmer.
4. Chaque création/modification génère une entrée dans le journal d'audit.

#### Parcours ADM-02 — Référentiels (EC-ADM-02)

1. Aller sur `/admin/referentiels` (sidebar).
2. Consulter les listes : départements, matières, enseignants, groupes, types d'enseignement.

#### Parcours ADM-03 — Paramètres (EC-ADM-03)

1. Aller sur `/admin/params` (sidebar).
2. Consulter les paramètres système (thème, langue, seuils de charge).

#### Parcours ADM-04 — Journal d'audit (EC-ADM-04)

1. Aller sur `/admin/audit` (sidebar).
2. Le tableau affiche les entrées d'audit : action, horodatage, utilisateur, entité, entitéId, métadonnées.
3. Utiliser les filtres pour restreindre par utilisateur, entité ou action.


---

### 2.2 Gestionnaire (`gest`)

Le gestionnaire pilote le cycle complet : initialisation, plans, contraintes, génération, sélection, édition, publication.

#### Parcours GES-01 — Initialisation de l'année/semestre (EC-GES-01)

1. Se connecter avec un compte `gest` ou `admin`.
2. Aller sur `/ges/init` pour initialiser une nouvelle année universitaire et un nouveau semestre.
3. Sélectionner l'année et le semestre, puis cliquer sur « Initialiser ».
4. Une version `initial` est créée automatiquement et devient la version en cours d'édition.

#### Parcours GES-02 — Plans d'études et contraintes (EC-GES-02, EC-GES-03)

1. Se connecter avec `gest@takt.internal`.
2. Aller sur `/ges/plans` pour consulter les plans d'études par département/semestre.
3. Aller sur `/ges/constraints` pour saisir ou consulter les contraintes de planification.
4. Valider les données avant de lancer la génération.

#### Parcours GES-03 — Génération de l'emploi du temps (EC-GES-04)

1. Aller sur `/ges/generate` (sidebar).
2. Sélectionner l'année, le semestre et le département.
3. Cliquer sur "Lancer la génération".
4. Le solveur CP-SAT calcule les scénarios possibles.
5. En recette, le solveur CP-SAT réel est déployé ; le temps de calcul dépend
   du volume de la génération.

#### Parcours GES-04 — Sélection de scénario (EC-GES-05)

1. Aller sur `/ges/scenarios` (sidebar).
2. La liste des scénarios générés s'affiche avec leur score global et leurs sous-scores.
3. Sélectionner le scénario souhaité et cliquer sur "Adopter".
4. Le système crée les séances et passe la version en état "édition".


#### Parcours GES-05 — Édition EDT et verrous de séance (EC-GES-06, EC-GES-12)

1. Aller sur `/ges/edt` pour consulter la grille de l'emploi du temps.
2. Aller sur `/ges/locks` pour gérer les verrous de séance (verrouiller/déverrouiller une séance).
3. Acquérir un bail d'édition avant de modifier une séance (le bail expire automatiquement).
4. Les conflits (salle, enseignant, groupe) sont détectés en temps réel.

#### Parcours GES-06 — Soumission de la répartition (EC-GES-08)

1. Se connecter avec un compte `gest`.
2. Aller sur `/ges/submit` pour accéder à l'écran de soumission.
3. Sélectionner la version en édition dans la liste déroulante.
4. Vérifier que le taux de couverture global est de 100 % et qu'aucun conflit dur ne persiste.
5. Vérifier les verrous de séance résolus et non résolus.
6. Cliquer sur « Soumettre pour validation Département » pour passer la version en `valid_pedag` et notifier les responsables de département.

#### Parcours GES-07 — Publication et exports (EC-GES-09, EC-GES-11)

1. Aller sur `/ges/publish` pour publier une version validée (passe l'état en "publie", rend la version immuable).
2. Aller sur `/ges/exports` pour exporter :
   - Export ICS (calendrier)
   - Export PDF (grille imprimable)
   - Export XLSX (données brutes)
3. Une fois publiée, la version ne peut plus être modifiée (seule transition : `publie → archive`).

#### Parcours GES-08 — Création d'une version depuis une archive (EC-GES-10)

1. Aller sur `/ges/archive` (sidebar).
2. Sélectionner une version archivée existante.
3. Cliquer sur "Créer une version depuis cette archive".
4. Une nouvelle version est créée en état "brouillon" à partir des données de l'archive.


---

### 2.3 Responsable de département (`rdep`)

Le responsable de département gère la répartition pédagogique de son département et la valide.

#### Parcours RDEP-01 — Répartition pédagogique (EC-RDEP-01)

1. Se connecter avec `rdep@takt.internal`.
2. Aller sur `/rdep/allocation` (sidebar).
3. L'écran affiche les affectations pédagogiques du département (enseignant → matière / groupe, volume hebdo).
4. Utiliser la barre de recherche pour filtrer par enseignant ou matière.
5. **Créer une affectation** : cliquer sur "Ajouter", remplir le formulaire, valider.
6. **Modifier** : cliquer sur l'icône crayon, modifier, valider.
7. **Supprimer** : cliquer sur l'icône poubelle, confirmer.
8. Le calcul de charge s'affiche en temps réel (taux de dépassement, alertes).
9. Si des matières n'ont pas d'affectation, une alerte s'affiche.

#### Parcours RDEP-02 — Validation départementale (EC-RDEP-03)

1. Aller sur `/rdep/validate` (sidebar).
2. Consulter l'état de validation du département.
3. Si toutes les matières sont affectées et qu'il n'y a pas d'alerte bloquante, cliquer sur "Valider".
4. La répartition passe en état "validé" pour le département (lecture seule ensuite).

---

### 2.4 Direction (`dir`)

La direction consulte les scénarios générés, prend des décisions et valide les versions.

#### Parcours DIR-01 — Validation de la Direction (EC-DIR-01 à EC-DIR-05)

1. Se connecter avec `dir@takt.internal`.
2. Aller sur `/dir/scenario` pour consulter la liste des scénarios générés par les gestionnaires.
3. Aller sur `/dir/decision` pour prendre une décision sur un scénario (accepter, rejeter, demander des modifications).
4. Aller sur `/dir/reject` pour rejeter un scénario avec motif.
5. Aller sur `/dir/archive` pour consulter les versions archivées.
6. Aller sur `/dir/exports` pour exporter les décisions et les données de validation.


---

## 3. Cas d'erreur et résolution

| Symptôme | Cause probable | Résolution |
|----------|---------------|------------|
| "Identifiants incorrects" (401) | Email ou mot de passe erroné | Vérifier l'email (`@takt.internal`) et le mot de passe du seed |
| Page blanche après connexion | Session expirée ou token invalide | Se reconnecter ; l'access token expire après 15 minutes |
| Bouton "Valider" désactivé (RDEP-02) | Matières sans affectation ou alerte bloquante | Compléter les affectations manquantes ou lever l'alerte |
| "Aucune affectation" (RDEP-01) | Aucune donnée de répartition pour ce département | Créer des affectations via le bouton "Ajouter" |
| Génération ne retourne aucun scénario | Préconditions non satisfaites, contraintes incompatibles ou incident du solveur CP-SAT | Vérifier les préconditions et les verrous sur `EC-GES-04`, puis consulter les logs de génération ; si le problème persiste, consigner une nouvelle anomalie dans le PV |
| 403 sur un écran | Rôle insuffisant pour cet écran | Vérifier que votre rôle autorise l'accès à cet écran |
| Export ne se déclenche pas | Version non publiée | Publier la version avant d'exporter |

---

## 4. FAQ

**Q : Pourquoi ne puis-je pas créer une année universitaire ?**
R : Utiliser l'écran d'initialisation EC-GES-01 (`/ges/init`). Saisir l'année universitaire et le numéro de semestre, puis cliquer sur « Initialiser ». Une version `initial` est créée automatiquement.

**Q : Pourquoi le bouton "Valider" est-il grisé ?**
R : Soit des matières n'ont pas d'affectation, soit une alerte bloquante (dépassement de charge) empêche la validation.

**Q : Puis-je modifier une version publiée ?**
R : Non. Une version publiée est immuable. Seule la transition `publie → archive` est possible.

**Q : Où trouver le journal d'audit ?**
R : Écran EC-ADM-04 (`/admin/audit`), réservé au rôle administrateur.

**Q : Pourquoi ne reçois-je pas d'email de notification ?**
R : Le SMTP est en mode mock en environnement de recette. Aucun email n'est envoyé.

---

## 5. Glossaire

| Terme | Définition |
|-------|------------|
| Affectation pédagogique | Lien entre un enseignant, une matière, un groupe et un volume horaire hebdomadaire |
| Bail d'édition | Verrou temporaire permettant à un utilisateur de modifier une séance ou une affectation |
| Conflit | Situation où deux séances utilisent la même ressource (salle, enseignant, groupe) en même temps |
| Départements | Unité pédagogique à laquelle sont rattachés les enseignants, matières et groupes |
| Écran EC-* | Interface utilisateur identifiée par un code (ex: EC-RDEP-01) |
| Journal d'audit | Historique immutable de toutes les mutations métier (qui, quoi, quand, métadonnées) |
| Parcours UF-* | Scénario métier identifié dans les spécifications (ex: UF-GES-01) |
| Plan d'études | Liste des matières enseignées pour un département et un semestre |
| Scénario | Résultat d'une génération : proposition d'emploi du temps avec un score de qualité |
| Solveur CP-SAT | Moteur de résolution de contraintes qui génère les scénarios d'emploi du temps |
| Version | État d'un emploi du temps (initial, rep_pedag, brouillon, generation, edition, valide, publie, archive) |

