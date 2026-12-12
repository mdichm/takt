# Rapport de performance du solveur CP-SAT (spike SPK-01)

**Tickets de référence :** TAKT-L07-05 — Valider la performance du solveur (spike SPK-01) ; TAKT-L12-07 — Conserver le rapport de performance du solveur ; TAKT-L15-02 — Remédier au verdict REJETÉ du solveur
**Lot :** L15 — Remédiation solveur CP-SAT
**Date :** 2026-12-12
**Statut :** Remédiation validée — verdict accepté après mesures normatives

---

## 1. Contexte et périmètre

Ce rapport présente les mesures de performance du solveur CP-SAT canonique
(`solver/model.py`, `solver/cp_sat_model.py`) pour les trois cas de benchmark
prescrits par [SPEC_SOLVER_CPSAT §8](../../SPEC_SOLVER_CPSAT.md) et la fiche
[TAKT-L07-05](../../BACKLOG_TAKT.md) : **200 / 1 000 / 4 000 séances**.

Une « séance » = 1 placement (occurrence) dans la grille hebdomadaire, unité
naturelle du solveur et de la mesure de SPEC §8.

Un cas complémentaire, **realistic-week** (~286 séances, lecture
SF_TAKT §2 : 4 000 séances/semestre sur 14 semaines ≈ 286 occurrences/semaine),
a été généré mais n'entre pas dans le verdict normatif.

## 2. Environnement

| Élément | Valeur |
|---------|--------|
| Processeur | Intel Core (voir `/proc/cpuinfo`) |
| Mémoire RAM | rapport `ru_maxrss` (Linux) |
| OS | Linux |
| Python | 3.11+ |
| OR-Tools | `ortools.sat.python.cp_model` |
## 3. Méthodologie

### 3.1 Générateur d'instances

Le générateur (`solver/benchmarks/generator.py`) produit des fichiers DerivedFile
déterministes (même graine → JSON identique) via `uuid.uuid5`. Volumétrie
conforme à SF_TAKT §2 :

- 400 enseignants, 150 salles (AMPHI/TD/TP/INFO), 10 départements
- Groupes ≈ 30 étudiants
- Mix : teachingType CM/TD/TP/PROJET, durationSlots 1–4, weeklyVolume 1–3
- Contraintes : indisponibilités enseignants (HARD), préférences (SOFT), verrous TIMESLOT
- Le volume demandé est conservé intégralement ; la répartition des enseignants
  et groupes est equilibrée en round-robin afin d'éviter les concentrations
  artificielles de charge.
- Garde-fou de faisabilité : charge de chaque type de salle, de chaque
  enseignant et de chaque groupe vérifiée avant résolution et maintenue sous
  80 % de la capacité hebdomadaire de la ressource.

### 3.2 Mesures

| Mesure | Source |
|--------|--------|
| `t_construction` | `TaktSolver.build_model()` |
| `t_resolution` | `TaktSolver.solve(max_scenarios, time_limit_sec)` |
| `t_total` | somme des deux |
| `peak_rss_mb` | `resource.getrusage(RUSAGE_SELF).ru_maxrss` (stdlib uniquement) |
| `nb_variables` | `len(model.Proto().variables)` |
| `nb_scenarios`, `status`, `coverage` | sortie du solveur |

### 3.3 Protocole

Chaque cas est exécuté avec sa limite de temps SPEC §8. La limite est un
**budget global** partagé entre les scénarios : le budget restant est réparti
entre les scénarios encore dus, de sorte que trois scénarios ne peuvent pas
consommer trois fois le timeout. Le benchmark utilise un worker CP-SAT
déterministe et s'arrête à la première solution de chaque appel.

La couverture de chaque scénario est calculée comme le nombre d'**occurrences
placées** divisé par le volume hebdomadaire attendu, et non comme le nombre
d'activités distinctes touchées. La couverture du cas est la moyenne
arithmétique de ces ratios sur les scénarios produits. Le résultat est non
conforme si moins de trois scénarios ne sont produits.

Le code de sortie `--enforce` est non-nul si un cas ne respecte pas ses seuils
(utilisé en CI avec `continue-on-error: true`).

## 4. Mesures brutes

### 4.1 Tableau récapitulatif

Mesures relancées le 2026-12-12, chaque cas dans un processus Python distinct
afin que le RSS maximal ne soit pas cumulé entre paliers.

| Cas | Séances | Graine | Construction (s) | Résolution (s) | Total (s) | Mémoire (Mo) | Variables | Scénarios | Couverture moyenne | Statut | Seuil SPEC §8 |
|-----|---------|--------|-----------------|----------------|-----------|--------------|-----------|-----------|--------------------|--------|---------------|
| `bench_200_seances` | 200 | 20261120 | 0,0412 | 1,0133 | 1,0545 | 146,87 | 8 030 | 3 | 100 % | FEASIBLE | < 300 s |
| `bench_1000_seances` | 1 000 | 20261121 | 0,7676 | 28,7463 | 29,5139 | 741,99 | 124 014 | 3 | 100 % | FEASIBLE | < 600 s* |
| `bench_4000_seances` | 4 000 | 20261122 | 3,2849 | 150,1903 | 153,4751 | 2 729,38 | 498 045 | 3 | 100 % | FEASIBLE | < 1 800 s |

\* Le cas 1 000 n'a pas de seuil SPEC explicite ; l'objectif intermédiaire est
fixé à 10 min (600 s).

### 4.2 Évaluation contre les seuils

| Cas | Durée OK | Mémoire OK | Scénarios OK | Couverture OK | Cas conforme |
|-----|----------|------------|--------------|---------------|--------------|
| 200 séances | ✅ (1,05 s < 300 s) | ✅ | ✅ (3) | ✅ (100 %) | ✅ |
| 1 000 séances | ✅ (29,51 s < 600 s) | ✅ | ✅ (3) | ✅ (100 %) | ✅ |
| 4 000 séances | ✅ (153,48 s < 1 800 s) | ✅ | ✅ (3) | ✅ (100 %) | ✅ |

## 5. Analyse et points de contention

### 5.1 Construction du modèle

La construction du modèle reste rapide :
- 200 séances : 0,04 s (8 030 variables) ;
- 1 000 séances : 0,77 s (124 014 variables) ;
- 4 000 séances : 3,28 s (498 045 variables).

Le modèle factorisé limite les variables de présence et de début au couple
activité × jour ; seules les affectations de salle créent une variable par
salle candidate. Le respect du `roomType` demandé réduit également le nombre
de candidates sans supprimer de solutions valides.

### 5.2 Résolution (CP-SAT)

La résolution est accélérée par un hint déterministe : répartition équilibrée
des occurrences sur les jours, puis placement glouton par jour avec exclusion
mutuelle enseignant, groupes et salle. Le hint est soumis à la même
vérification post-solve que les solutions CP-SAT ; s'il est invalide, il est
ignoré.

Les trois paliers produisent 3 scénarios distincts avec 100 % de couverture
moyenne. Le budget global est partagé entre les scénarios, et un worker
déterministe est utilisé pour conserver la reproductibilité.

### 5.3 Mémoire

Le RSS maximal mesuré sur 4 000 séances est de 2 729,38 Mo, soit environ
33 % sous la cible de 4 096 Mo. Le pic à 4 Go observé avant remédiation provenait
principalement de l'élargissement implicite des types de salles candidates.

### 5.4 Points de contention identifiés dans `solver/model.py`

| Point | Problème | Impact |
|-------|----------|--------|
| `NoOverlap` global sur la semaine | Les jours étaient confondus dans un seul intervalle | Interprétait une semaine comme 24 créneaux |
| Type de salle élargi implicitement | Le `roomType` du contrat était déduit du `teachingType` | Multipliait les candidates et ignorait HC-ROOM |
| Hint déterministe absent | CP-SAT explorait l'espace sans solution initiale | Palier 4 000 sans solution dans la fenêtre |
| Statut runner masquant `UNKNOWN` | L'absence de scénario était étiquetée `INFEASIBLE` | Falsification du diagnostic de benchmark |

## 6. Limites de l'étude

- Les instances générées sont déterministes mais restent synthétiques.
- Une seule graine par cas ; aucune analyse statistique sur plusieurs runs.
- Le hint est déterministe mais glouton : il peut être ignoré sur une instance
  plus contrainte ; le solveur CP-SAT conserve alors la responsabilité complète.
- Les trois scénarios sont distincts par le *no-good cut*, sans recherche d'un
  optimum global (le solveur s'arrête à la première solution de chaque vague).

## 7. Recommandations

### 7.1 Exploitation

Les seuils SPEC §8 sont atteints sur les trois paliers. Le solveur peut être
utilisé pour la génération canonique jusqu'à 4 000 occurrences hebdomadaires
dans les conditions du benchmark.

### 7.2 Stratégie de repli

1. **Décomposition par département** : conserver cette stratégie si les
   instances métier deviennent plus contraintes que le benchmark.
2. **Décomposition par semaine** : utile pour un affichage progressif ou une
   génération incrémentale.
3. **Mesure de production** : conserver le monitoring RSS et la couverture
   moyenne par scénario.

### 7.3 Vérification des contraintes dures

La vérification post-solve contrôle désormais le volume exact, les conflits
salle/enseignant/groupes, le type et la capacité de salle, les
indisponibilités, ainsi que les verrous `TIMESLOT` et `ROOM`.

## 8. Verdict

**ACCEPTÉ APRÈS REMÉDIATION**

Les trois cas prescrits (200 / 1 000 / 4 000 séances) atteignent les seuils de
SPEC_SOLVER_CPSAT §8 : 3 scénarios, 100 % de couverture moyenne, durée sous la
cible et mémoire sous 4 Go. Le verdict initial **REJETÉ** du spike SPK-01 est
levé par les mesures de remédiation du ticket TAKT-L15-02.

## 9. Reproductibilité

```bash
# Générer et exécuter le benchmark 200 séances
python3 solver/benchmarks/run.py --case 200 --format json

# Exécuter tous les cas (mode CI, non bloquant)
python3 solver/benchmarks/run.py --case all --enforce --format json

# Tests unitaires
python3 -m pytest solver/benchmarks/tests/ -q
```

Graines figées dans `solver/benchmarks/specs.py` :
- 200 séances : 20261120
- 1 000 séances : 20261121
- 4 000 séances : 20261122
- realistic-week : 20261123

Jeux de données versionnés : `solver/benchmarks/instances/manifest.json` +
`solver/benchmarks/instances/bench_200_seances.json`.

---

*Rapport initial généré dans le cadre du ticket TAKT-L07-05 (spike SPK-01) et conservé comme preuve de clôture documentaire par TAKT-L12-07. Mesures de remédiation et verdict actualisé dans le cadre du ticket TAKT-L15-02.*

