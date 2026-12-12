<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L15-02

- **Ticket** : TAKT-L15-02 — Remédier au verdict REJETÉ du solveur et produire de nouvelles preuves de performance
- **Statut** : Terminé
- **SP** : 8
- **Exigences** : EX-PRI-01, SPK-01, TE-ARCH-01, HC-ROOM-01, HC-STR-04, SPEC_SOLVER_CPSAT §8, docs/RAPPORT_PERFORMANCE_SOLVER.md

## Références de preuve

- `649a828` — mention explicite du ticket ; implémentation de la remédiation, des tests et des documents de référence.

## Livrables

- Modèle CP-SAT factorisé activité × jour × salle avec contraintes `NoOverlap` partitionnées par jour.
- Filtrage strict des salles par `activity.roomType` ; `ANY` accepte toutes les salles compatibles.
- Hint déterministe : répartition équilibrée sur les jours puis placement glouton ; injection uniquement après validation stricte des contraintes dures.
- Vérification post-solve renforcée : type et capacité de salle, indisponibilités, verrous, volumes et conflits salle, enseignant et groupes.
- Benchmark normatif exigeant trois scénarios et une couverture moyenne de 100 %.

## Mesures normatives

| Occurrences | Statut | Scénarios | Couverture | Durée totale | Mémoire maximale | Variables | Verdict |
|-------------|--------|-----------|------------|--------------|-------------------|-----------|---------|
| 200 | FEASIBLE | 3 | 100 % | 1,05 s | 146,87 Mo | 8 030 | OK |
| 1 000 | FEASIBLE | 3 | 100 % | 29,51 s | 741,99 Mo | 124 014 | OK |
| 4 000 | FEASIBLE | 3 | 100 % | 153,48 s | 2 729,38 Mo | 498 045 | OK |

Les trois cas respectent les seuils de `SPEC_SOLVER_CPSAT` §8 : durée inférieure à la cible, mémoire inférieure à 4 Go, trois scénarios et couverture moyenne d'au moins 95 %. Le verdict du rapport de performance est **ACCEPTÉ APRÈS REMÉDIATION**.

## Vérification

- `python3 -m pytest solver/tests/ solver/benchmarks/tests/ -q --disable-warnings --maxfail=3` : 87 tests réussis.
- `python3 -m compileall -q solver` : réussi.
- Benchmark normatif complet avec `--enforce` : code de sortie 0 ; les cas 200, 1 000 et 4 000 sont tous `FEASIBLE`, avec 3 scénarios et 100 % de couverture moyenne. Sortie persistée dans `/tmp/takt_bench_all_final.out`.

## Qualification

Ce rapport est contrôlé par `verifier_preuves_tickets()` à partir de `docs/ticket_evidence.json` et de `docs/tools/tickets_data.py`. Les preuves fonctionnelles sont conservées dans `docs/RAPPORT_PERFORMANCE_SOLVER.md`, les tests du solveur et les artefacts du benchmark normatif.
