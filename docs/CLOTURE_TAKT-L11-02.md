# Rapport de clôture — TAKT-L11-02 (Monitoring)

**Ticket :** Mettre en place le monitoring (Prometheus, Grafana, Alertmanager)  
**Branche :** `feat/TAKT-L11-02-monitoring-prometheus-grafana-alertmanager`  
**Commit :** `aa010a8 feat: implémenter le monitoring Prometheus/Grafana/Alertmanager (TAKT-L11-02)`  
**État :** Terminé

## Livré

### Backend (instrumentation, 9 fichiers)
`apps/backend/src/instrumentation/` — aucun module métier n’a été modifié (GG-13 respecté ; l’import unique est `CommonModule` pour le token `PRISMA`).

- `metrics.registry.ts` — 21 métriques déclarées (2 infra HTTP, 14 métier, 5 solver CP-SAT), noms et unités conformes à SPEC_MONITORING §3–§5.
- `metrics.service.ts` — façade + API publique pour les métriques non encore câblées en base.
- `metrics.controller.ts` — `GET /metrics`, `@RawResponse()`, hors préfixe `api/v1`, contenu brut `text/plain; version=0.0.4` (non enveloppé, conforme GG-06).
- `http-metrics.middleware.ts` — instrumentation globale de toutes les requêtes HTTP (`http_request_duration_seconds`, `http_requests_total`).
- `business-collector.service.ts` — collecteur Prisma toutes les 15 s (`setInterval().unref()`), lectures uniquement dans `instrumentation/`.
- `instrumentation.module.ts` — module transverse, enregistre le middleware globalement.
- `metrics.registry.spec.ts`, `http-metrics.middleware.spec.ts`, `metrics.integration.test.ts` — tests unitaires + d’intégration.

### Stack monitoring (monitoring/, 17 fichiers)
- `prometheus/prometheus.yml` — jobs scrape : backend (`/metrics`), frontend (blackbox-exporter), postgres, node.
- `prometheus/rules/takt-alerts.yml` — 3 règles d’alerte (ServiceDown, GenerationFailureRateHigh, SolverQueueBacklog).
- `alertmanager/alertmanager.yml` — routage critical / warning.
- `docker-compose.monitoring.yml` — stack autonome (prometheus, alertmanager, grafana, exporters).
- `grafana/dashboards/*.json` — 3 dashboards (infrastructure, métier, solver).
- `grafana/provisioning/` — datasource Prometheus + provider de dashboards.
- `blackbox/blackbox.yml` — sonde HTTP frontend.
- `runbooks/*.md` — 7 runbooks d’incident.

### Intégration
- `apps/bootstrap.ts` / `openapi-generator.ts` : `exclude: ['health', 'metrics']` pour hors préfixe.
- `apps/app.module.ts` : `InstrumentationModule` ajouté.
- `docs/openapi.yaml` régénéré via `pnpm check-openapi --write` (+16 lignes : path `/metrics`) → `check-openapi` vert.
- `docs/ST_TAKT.md` §0.1 : ligne « Métriques applicatives — prom-client » (validation GG-02).
- `apps/backend/package.json` + `pnpm-lock.yaml` : ajout `prom-client@15.1.3`.

### Preuves de validation
- `pnpm test` (unitaires) : 58 fichiers, 434 tests passés.
- `pnpm test:integration` (`metrics.integration.test.ts`) : 2 tests passés.
- `pnpm lint` : propre, 0 avertissement.
- `pnpm typecheck` : aucune erreur dans les fichiers nouveaux (3 erreurs pré-existantes sur `security.ts` / `security-event.token.ts`, hors périmètre).
- `pnpm check-openapi` : vert.
- `docker compose -f monitoring/docker-compose.monitoring.yml config` : valide.
- Stack montée avec succès : Prometheus healthy, 3 règles d’alerte chargées, Alertmanager healthy.

## Écart de périmètre connu
Trois métriques déclarées mais **non alimentées par la base** (API publique de `MetricsService` exposée, câblage dans les modules métier hors périmètre TAKT-L11-02) :
1. `takt_exports_failed_total`
2. `takt_incompatible_locks_detected_total`
3. `takt_solver_status` / `takt_solver_memory_bytes` (solveur CP-SAT non branché au backend)

## Gaps identifiés (6)

| # | Gap | Impact | Disposition |
|---|-----|--------|-------------|
| 1 | `takt_exports_failed_total` sans source DB | Métrique à 0 en permanence | Câblage module `exports` (ticket ultérieur) |
| 2 | `takt_incompatible_locks_detected_total` sans source DB | Métrique à 0 en permanence | Câblage moteur de verrous (ticket ultérieur) |
| 3 | `takt_solver_status` / `takt_solver_memory_bytes` non alimentés | Solveur CP-SAT non branché au backend | Intégration solveur (ticket ultérieur) |
| 4 | `docker-compose.prod.yml` : 3 chemins vers les fichiers monitoring cassés | Hors périmètre (TAKT-L11-04) | À traiter par TAKT-L11-04 |
| 5 | Loki / Promtail non livré | Décision d’exclusion (SPEC §2) | Non retenu pour ce lot |
| 6 | 3 règles d’alerte livrées (MVP) vs ensemble complet SPEC §6–§7 | Couverture d’alerte partielle | Règles restantes à ajouter aux prochains lots |

## Suivi
- Backlog : `TAKT-L11-02` passé `Terminé`, artefacts `dist/` régénérés (`build_backlog.py`, `velocity_tracker.py`).
- PR : à ouvrir vers `develop` une fois la revue terminée.
