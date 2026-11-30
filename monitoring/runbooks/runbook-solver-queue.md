# Runbook — SolverQueueBacklog

## Alerte
`takt_solver_queue_depth > 5` pendant 5 min.
Criticité : avertissement.

## Action immédiate
1. Vérifier l’état des jobs pg-boss (en attente / en cours / échoués).
2. Vérifier les ressources du worker solver (CPU, mémoire).
3. Réduire la concurrence de génération si le worker est saturé.
4. Redémarrer le worker solver si bloqué.

## Escalade
DevOps + Backend Lead.
