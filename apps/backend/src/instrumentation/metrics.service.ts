// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Service de métriques Prometheus
// Fichier : apps/backend/src/instrumentation/metrics.service.ts
// Ticket : TAKT-L11-02
//
// Façade autour du registre `MetricsRegistry`.
// Fournit :
//   - l’incrémentation/observation des métriques par le collecteur métier ;
//   - une API publique pour les métriques non encore alimentées par la base
//     (export échoué, verrou incompatible, statut/mémoire solver) en attendant
//     leur câblage dans les modules métier (écart écarté au rapport de clôture).
// ============================================================================

import { Injectable, Logger } from '@nestjs/common';
import { MetricsRegistry, metricsRegistry } from './metrics.registry';

/** Statut solver encodé en gauge (0-5). */
export enum SolveurStatutCode {
  INCONNU = 0,
  INFEASIBLE = 1,
  TIMEOUT = 2,
  PARTIAL = 3,
  FEASIBLE = 4,
  OPTIMAL = 5,
}

/** Façade d’accès aux 21 métriques du registre. */
@Injectable()
export class MetricsService {
  private readonly logger = new Logger(MetricsService.name);

  constructor(private readonly registry: MetricsRegistry) {
    // Le registre est injecté pour garantir une instance unique partagée
    // entre le contrôleur /metrics, le middleware HTTP et le collecteur.
  }

  /** Retourne le registre sous-jacent (contrôleur /metrics). */
  getRegistry(): MetricsRegistry {
    return this.registry;
  }

  // --- Infra HTTP (appelées par le middleware) ------------------------------

  observeRequestDuration(method: string, route: string, status: number, seconds: number): void {
    this.registry.httpRequestDuration.observe({ method, route, status: String(status) }, seconds);
  }

  incRequestsTotal(method: string, route: string, status: number): void {
    this.registry.httpRequestsTotal.inc({ method, route, status: String(status) });
  }

  // --- Métier (appelées par le collecteur Prisma) --------------------------

  incGenerationsStarted(quantite = 1, generationId = 'global'): void {
    this.registry.generationsStartedTotal.inc({ generationId }, quantite);
  }

  incGenerationsCompleted(quantite = 1, generationId = 'global'): void {
    this.registry.generationsCompletedTotal.inc({ generationId }, quantite);
  }

  incGenerationsFailed(quantite = 1, generationId = 'global'): void {
    this.registry.generationsFailedTotal.inc({ generationId }, quantite);
  }

  observeGenerationDuration(generationId: string, seconds: number): void {
    this.registry.generationDurationSeconds.observe({ generationId }, seconds);
  }

  setScenariosGenerated(generationId: string, value: number): void {
    this.registry.scenariosGenerated.set({ generationId }, value);
  }

  setCoverageRatio(value: number): void {
    this.registry.coverageRatio.set(value);
  }

  setVersionsStuck24h(value: number): void {
    this.registry.versionsStuck24h.set(value);
  }

  setActiveEditionLocks(value: number): void {
    this.registry.activeEditionLocks.set(value);
  }

  incWorkflowTransitions(): void {
    this.registry.workflowTransitionsTotal.inc();
  }

  incWorkflowRejectedDir(): void {
    this.registry.workflowRejectedDirTotal.inc();
  }

  incWorkflowSubmittedDir(): void {
    this.registry.workflowSubmittedDirTotal.inc();
  }

  incExportsGenerated(): void {
    this.registry.exportsGeneratedTotal.inc();
  }

  // --- Solver (collecteur Prisma + API publique) ---------------------------

  observeSolverSolveDuration(status: string, seconds: number): void {
    this.registry.solverSolveDurationSeconds.observe({ status }, seconds);
  }

  setSolverQueueDepth(value: number): void {
    this.registry.solverQueueDepth.set(value);
  }

  observeSolverQueueWait(seconds: number): void {
    this.registry.solverQueueWaitSeconds.observe({}, seconds);
  }

  setSolverStatus(status: string): void {
    let code: number;
    switch (status) {
      case 'OPTIMAL':
        code = SolveurStatutCode.OPTIMAL;
        break;
      case 'FEASIBLE':
        code = SolveurStatutCode.FEASIBLE;
        break;
      case 'PARTIAL':
        code = SolveurStatutCode.PARTIAL;
        break;
      case 'TIMEOUT':
        code = SolveurStatutCode.TIMEOUT;
        break;
      case 'INFEASIBLE':
        code = SolveurStatutCode.INFEASIBLE;
        break;
      default:
        code = SolveurStatutCode.INCONNU;
        this.logger.warn(`Statut solver inconnu ignoré : ${status}`);
        return;
    }
    this.registry.solverStatus.set(code);
  }

  setSolverMemoryBytes(value: number): void {
    this.registry.solverMemoryBytes.set(value);
  }

  // --- API publique (métriques non encore alimentées par la base) ----------

  /** À appeler par le module exports en cas d’échec d’export (hors périmètre L11-02). */
  incExportFailure(): void {
    this.registry.exportsFailedTotal.inc();
  }

  /** À appeler par le moteur de verrous en cas de verrou incompatible (hors périmètre L11-02). */
  incIncompatibleLock(): void {
    this.registry.incompatibleLocksDetectedTotal.inc();
  }
}

export const metricsService = new MetricsService(metricsRegistry);
