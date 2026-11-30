# Runbook — GenerationFailureRateHigh

## Alerte
`rate(takt_generations_failed_total[1h]) / rate(takt_generations_started_total[1h]) > 0.05` pendant 5 min.
Criticité : critique.

## Action immédiate
1. Consulter les logs du worker solver et du backend (générations en état ECHEC).
2. Vérifier les contraintes pédagogiques et les verrous d’édition actifs.
3. Vérifier la file d’attente solver (`takt_solver_queue_depth`).
4. Relancer les générations en échec depuis l’interface.

## Escalade
Backend Lead.
