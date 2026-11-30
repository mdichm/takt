# Runbook — VersionsStuckInWorkflow

## Alerte
`takt_versions_stuck_24h > 0` pendant 10 min.
Criticité : avertissement.

## Action immédiate
1. Identifier les versions bloquées (état != publie/archive depuis > 24h).
2. Contacter les propriétaires (gestionnaire / responsable de département / direction).
3. Forcer la transition si nécessaire (droit admin).

## Escalade
MOA.
