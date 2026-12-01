// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Registre des métriques Prometheus
// Fichier : apps/backend/src/instrumentation/metrics.registry.ts
// Ticket : TAKT-L11-02
//
// Déclare les 21 métriques exposées sur `GET /metrics` (SPEC_MONITORING §3–§5) :
//   - 2 métriques techniques (infra HTTP, fournies par le middleware)
//   - 14 métriques métier (alimentées par le collecteur Prisma ou l'API publique)
//   - 5 métriques solver CP-SAT (collecteur Prisma ou API publique)
//
// Les 8 métriques infra restantes (up, pg_*, node_*) proviennent des
// exporters embarqués dans la stack monitoring.
// ============================================================================

import { Registry, Counter, Histogram, Gauge } from 'prom-client';

/** Registre des métriques exposées sur `GET /metrics`. */
export class MetricsRegistry {
  readonly registry: Registry;

  // -- Infra (exposées par le backend) ---------------------------------------
  readonly httpRequestDuration: Histogram<string>;
  readonly httpRequestsTotal: Counter<string>;

  // -- Métier ----------------------------------------------------------------
  readonly generationsStartedTotal: Counter<string>;
  readonly generationsCompletedTotal: Counter<string>;
  readonly generationsFailedTotal: Counter<string>;
  readonly generationDurationSeconds: Histogram<string>;
  readonly scenariosGenerated: Gauge<string>;
  readonly coverageRatio: Gauge<string>;
  readonly versionsStuck24h: Gauge<string>;
  readonly workflowTransitionsTotal: Counter<string>;
  readonly workflowRejectedDirTotal: Counter<string>;
  readonly workflowSubmittedDirTotal: Counter<string>;
  readonly exportsGeneratedTotal: Counter<string>;
  readonly exportsFailedTotal: Counter<string>;
  readonly activeEditionLocks: Gauge<string>;
  readonly incompatibleLocksDetectedTotal: Counter<string>;

  // -- Solver CP-SAT ----------------------------------------------------------
  readonly solverSolveDurationSeconds: Histogram<string>;
  readonly solverQueueDepth: Gauge<string>;
  readonly solverQueueWaitSeconds: Histogram<string>;
  readonly solverStatus: Gauge<string>;
  readonly solverMemoryBytes: Gauge<string>;

  constructor() {
    this.registry = new Registry();
    this.registry.setDefaultLabels({ app: 'takt-backend' });

    // --- Infra HTTP ----------------------------------------------------------
    this.httpRequestDuration = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'Durée des requêtes HTTP en secondes',
      labelNames: ['method', 'route', 'status'],
      buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
      registers: [this.registry],
    });
    this.httpRequestsTotal = new Counter({
      name: 'http_requests_total',
      help: 'Nombre total de requêtes HTTP',
      labelNames: ['method', 'route', 'status'],
      registers: [this.registry],
    });

    // --- Métier ---
    this.generationsStartedTotal = new Counter({
      name: 'takt_generations_started_total',
      help: 'Nombre de générations lancées',
      labelNames: ['generationId'],
      registers: [this.registry],
    });
    this.generationsCompletedTotal = new Counter({
      name: 'takt_generations_completed_total',
      help: 'Nombre de générations terminées avec succès',
      labelNames: ['generationId'],
      registers: [this.registry],
    });
    this.generationsFailedTotal = new Counter({
      name: 'takt_generations_failed_total',
      help: 'Nombre de générations échouées',
      labelNames: ['generationId'],
      registers: [this.registry],
    });
    this.generationDurationSeconds = new Histogram({
      name: 'takt_generation_duration_seconds',
      help: 'Durée d’une génération en secondes',
      labelNames: ['generationId'],
      buckets: [1, 10, 30, 60, 120, 300, 600],
      registers: [this.registry],
    });
    this.scenariosGenerated = new Gauge({
      name: 'takt_scenarios_generated',
      help: 'Nombre de scénarios générés par génération',
      labelNames: ['generationId'],
      registers: [this.registry],
    });
    this.coverageRatio = new Gauge({
      name: 'takt_coverage_ratio',
      help: 'Taux de couverture moyen (sous-score couverture / 100)',
      registers: [this.registry],
    });
    this.versionsStuck24h = new Gauge({
      name: 'takt_versions_stuck_24h',
      help: 'Nombre de versions bloquées depuis plus de 24 h',
      registers: [this.registry],
    });
    this.workflowTransitionsTotal = new Counter({
      name: 'takt_workflow_transitions_total',
      help: 'Nombre de transitions d’état de version',
      registers: [this.registry],
    });
    this.workflowRejectedDirTotal = new Counter({
      name: 'takt_workflow_rejected_dir_total',
      help: 'Nombre de rejets par la direction',
      registers: [this.registry],
    });
    this.workflowSubmittedDirTotal = new Counter({
      name: 'takt_workflow_submitted_dir_total',
      help: 'Nombre de soumissions à la direction',
      registers: [this.registry],
    });
    this.exportsGeneratedTotal = new Counter({
      name: 'takt_exports_generated_total',
      help: 'Nombre d’exports générés',
      registers: [this.registry],
    });
    this.exportsFailedTotal = new Counter({
      name: 'takt_exports_failed_total',
      help: 'Nombre d’échecs d’export',
      registers: [this.registry],
    });
    this.activeEditionLocks = new Gauge({
      name: 'takt_active_edition_locks',
      help: 'Nombre de bails d’édition actifs',
      registers: [this.registry],
    });
    this.incompatibleLocksDetectedTotal = new Counter({
      name: 'takt_incompatible_locks_detected_total',
      help: 'Nombre de verrous incompatibles détectés',
      registers: [this.registry],
    });

    // --- Solver CP-SAT ---
    this.solverSolveDurationSeconds = new Histogram({
      name: 'takt_solver_solve_duration_seconds',
      help: 'Durée de résolution du solveur en secondes',
      labelNames: ['status'],
      buckets: [1, 10, 30, 60, 120, 300],
      registers: [this.registry],
    });
    this.solverQueueDepth = new Gauge({
      name: 'takt_solver_queue_depth',
      help: 'Nombre de jobs solver en file d’attente',
      registers: [this.registry],
    });
    this.solverQueueWaitSeconds = new Histogram({
      name: 'takt_solver_queue_wait_seconds',
      help: 'Temps d’attente en file solver en secondes',
      buckets: [10, 30, 60, 120, 300, 600],
      registers: [this.registry],
    });
    this.solverStatus = new Gauge({
      name: 'takt_solver_status',
      help: 'Statut du dernier scénario (OPTIMAL=5, FEASIBLE=4, PARTIAL=3, TIMEOUT=2, INFEASIBLE=1)',
      registers: [this.registry],
    });
    this.solverMemoryBytes = new Gauge({
      name: 'takt_solver_memory_bytes',
      help: 'Mémoire peak RSS du worker solver en octets',
      registers: [this.registry],
    });
  }

  /** Expose le contenu du registre au format texte Prometheus. */
  async metrics(): Promise<string> {
    return this.registry.metrics();
  }

  /** Réinitialise toutes les métriques (utilisé en test uniquement). */
  reset(): void {
    this.registry.clear();
  }
}

export const metricsRegistry = new MetricsRegistry();
