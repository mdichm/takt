# Runbook — CoverageRatioLow

## Alerte
`avg(takt_coverage_ratio) < 0.8` pendant 5 min.
Criticité : critique.

## Action immédiate
1. Vérifier les données pédagogiques (affectations, salles, enseignants) de la version.
2. Identifier les générations avec un sous-score couverture faible.
3. Corriger les données source et relancer la génération.

## Escalade
MOA + Backend Lead.
