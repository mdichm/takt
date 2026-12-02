# Instrumentation Prometheus — TAKT

Ce module expose `GET /metrics` au format texte Prometheus et collecte les
métriques métier/solver depuis PostgreSQL toutes les 15 s.

## Métriques exposées (21)

| Catégorie | Métriques |
|-----------|-----------|
| Infra HTTP | `http_request_duration_seconds` (histogramme), `http_requests_total` |
| Métier | `takt_generations_{started,completed,failed}_total`, `takt_generation_duration_seconds`, `takt_scenarios_generated`, `takt_coverage_ratio`, `takt_versions_stuck_24h`, `takt_workflow_transitions_total`, `takt_workflow_rejected_dir_total`, `takt_workflow_submitted_dir_total`, `takt_exports_generated_total`, `takt_exports_failed_total`, `takt_active_edition_locks`, `takt_incompatible_locks_detected_total` |
| Solver | `takt_solver_solve_duration_seconds`, `takt_solver_queue_depth`, `takt_solver_queue_wait_seconds`, `takt_solver_status`, `takt_solver_memory_bytes` |

Les 8 métriques infra restantes (`up`, `pg_*`, `node_*`) sont fournies par les
exporters de la stack monitoring (`monitoring/`).

## Endpoint

- `GET /metrics` — hors préfixe `api/v1`, réponse brute `@RawResponse()`
  (non enveloppée), content-type `text/plain; version=0.0.4`.
- Middleware `HttpMetricsMiddleware` appliqué globalement (`*`).

## Collecteur

`BusinessCollectorService` interroge Prisma (token `PRISMA`) toutes les 15 s
(`setInterval().unref()`) :
- `Generation` (statut, durée) ; `Scenario` (nombre, couverture)
- `Version` (bloquées > 24 h)
- `JournalAudit` (transitions, rejets/soumissions direction)
- `Export` (comptage)
- `BailEdition` (baux actifs)
- `pgboss.job` (profondeur d’attente, temps d’attente)

## Tests

- `pnpm --filter @takt/backend test` → `metrics.registry.spec.ts`,
  `http-metrics.middleware.spec.ts`
- `pnpm --filter @takt/backend test:integration` →
  `metrics.integration.test.ts`

## Écart

Trois métriques ne sont pas encore alimentées par la base :
`takt_exports_failed_total`, `takt_incompatible_locks_detected_total`,
`takt_solver_status` / `takt_solver_memory_bytes`. L’API publique de
`MetricsService` les expose ; leur câblage dans les modules métier est hors
périmètre de TAKT-L11-02.
