// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Collecteur de métriques métier (Prisma)
// Fichier : apps/backend/src/instrumentation/business-collector.service.ts
// Ticket : TAKT-L11-02
//
// Collecte toutes les 15 s (setInterval + unref) les métriques métier et solver
// depuis PostgreSQL via le token `PRISMA` (déjà exporté par CommonModule).
// Aucune lecture hors `apps/backend/src/instrumentation/` : les 11 modules
// métier ne sont pas touchés (respect de GG-13 et de la matrice de dépendances).
//
// Métriques non encore disponibles en base (export échoué, verrou incompatible,
// statut/mémoire solver) sont exposées via l’API publique de MetricsService
// et restent à câbler dans les modules métier (écart rapporté au clôture).
// ============================================================================

import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PRISMA } from '../modules/common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { MetricsService } from './metrics.service';

const COLLECTE_INTERVALLE_MS = 15_000;

@Injectable()
export class BusinessCollectorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BusinessCollectorService.name);
  private timer?: NodeJS.Timeout;

  private dernierComptageGenerations = new Map<string, number>();
  private dernierComptageWorkflow = new Map<string, number>();
  private dernierComptageExport = 0;

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly metricsService: MetricsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.collecter(), COLLECTE_INTERVALLE_MS);
    this.timer.unref(); // ne bloque pas la fermeture du processus
    void this.collecter();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  /** Une passe de collecte de toutes les métriques métier + solver. */
  private async collecter(): Promise<void> {
    try {
      await this.collecterGenerations();
      await this.collecterScenarios();
      await this.collecterVersions();
      await this.collecterWorkflows();
      await this.collecterExports();
      await this.collecterBaux();
      await this.collecterSolver();
    } catch (err) {
      this.logger.warn(
        `Échec de la collecte des métriques métier : ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // ------------------------------------------------------------------ Générations

  private async collecterGenerations(): Promise<void> {
    const lignes = await this.prisma.$queryRawUnsafe<{ statut: string; n: string }[]>(
      `SELECT statut, count(*)::text AS n FROM "Generation" GROUP BY statut`,
    );
    for (const ligne of lignes) {
      const actuel = Number(ligne.n);
      const precedent = this.dernierComptageGenerations.get(ligne.statut) ?? 0;
      const delta = Math.max(0, actuel - precedent);
      this.dernierComptageGenerations.set(ligne.statut, actuel);
      if (delta === 0) {
        continue;
      }
      switch (ligne.statut) {
        case 'EN_COURS':
          this.metricsService.incGenerationsStarted(delta, 'global');
          break;
        case 'TERMINEE':
          this.metricsService.incGenerationsCompleted(delta, 'global');
          break;
        case 'ECHEC':
          this.metricsService.incGenerationsFailed(delta, 'global');
          break;
        default:
          // statut inconnu : ignoré
      }
    }

    // Durée de génération : on ré-observe les générations terminées (la moyenne
    // sum/count reste correcte malgré la ré-observation).
    const terminees = await this.prisma.generation.findMany({
      where: { statut: 'TERMINEE' },
      select: { id: true, dureeMs: true },
    });
    for (const gen of terminees) {
      if (gen.dureeMs) {
        this.metricsService.observeGenerationDuration(gen.id, gen.dureeMs / 1000);
      }
    }
  }

  // --------------------------------------------------------------- Scénarios

  private async collecterScenarios(): Promise<void> {
    // Nombre de scénarios par génération (gauge, peut redescendre).
    const generations = await this.prisma.generation.findMany({
      select: { id: true, nombreScenarios: true },
    });
    for (const gen of generations) {
      this.metricsService.setScenariosGenerated(gen.id, gen.nombreScenarios);
    }

    // Taux de couverture moyen = AVG(sousScores.coverage) / 100.
    const couverture = await this.prisma.$queryRawUnsafe<{ avg: string | null }[]>(
      `SELECT avg(("sousScores"->>'coverage')::numeric) AS avg FROM "Scenario"`,
    );
    const valeur = couverture[0]?.avg;
    if (valeur !== null && valeur !== undefined) {
      this.metricsService.setCoverageRatio(Number(valeur) / 100);
    }
  }

  // ------------------------------------------------------------------- Versions

  private async collecterVersions(): Promise<void> {
    const bloques = await this.prisma.version.count({
      where: {
        etat: { notIn: ['publie', 'archive'] },
        updatedAt: {
          lt: new Date(Date.now() - 24 * 60 * 60 * 1000),
        },
      },
    });
    this.metricsService.setVersionsStuck24h(bloques);
  }

  // ------------------------------------------------------------------- Workflow

  private async collecterWorkflows(): Promise<void> {
    const lignes = await this.prisma.$queryRawUnsafe<{ action: string; n: string }[]>(
      `SELECT metadonnees->>'action' AS action, count(*)::text AS n
       FROM "JournalAudit"
       WHERE action = 'TRANSITION_ETAT'
       GROUP BY metadonnees->>'action'`,
    );
    for (const ligne of lignes) {
      const actuel = Number(ligne.n);
      const precedent = this.dernierComptageWorkflow.get(ligne.action) ?? 0;
      const delta = Math.max(0, actuel - precedent);
      this.dernierComptageWorkflow.set(ligne.action, actuel);
      if (delta === 0) {
        continue;
      }
      switch (ligne.action) {
        case 'soumettreValidation':
          for (let i = 0; i < delta; i++) {
            this.metricsService.incWorkflowSubmittedDir();
          }
          break;
        case 'rejeterDirectionPedagogique':
        case 'rejeterDirectionPlanning':
          for (let i = 0; i < delta; i++) {
            this.metricsService.incWorkflowRejectedDir();
          }
          break;
        default:
          for (let i = 0; i < delta; i++) {
            this.metricsService.incWorkflowTransitions();
          }
      }
    }
  }

  // ------------------------------------------------------------------- Exports

  private async collecterExports(): Promise<void> {
    const actuel = await this.prisma.export.count();
    const delta = Math.max(0, actuel - this.dernierComptageExport);
    this.dernierComptageExport = actuel;
    for (let i = 0; i < delta; i++) {
      this.metricsService.incExportsGenerated();
    }
  }

  // ---------------------------------------------------------------------- Baux

  private async collecterBaux(): Promise<void> {
    const actifs = await this.prisma.bailEdition.count();
    this.metricsService.setActiveEditionLocks(actifs);
  }

  // ---------------------------------------------------------------------- Solver

  private async collecterSolver(): Promise<void> {
    // Profondeur de file : jobs pg-boss à l’état 'created'.
    const file = await this.prisma.$queryRawUnsafe<{ n: string }[]>(
      `SELECT count(*)::text AS n FROM pgboss.job WHERE state = 'created'`,
    );
    const profondeur = Number(file[0]?.n ?? 0);
    this.metricsService.setSolverQueueDepth(profondeur);

    // Temps d’attente en file (start_after - created_on), en secondes.
    const attentes = await this.prisma.$queryRawUnsafe<{ s: string | null }[]>(
      `SELECT EXTRACT(EPOCH FROM (start_after - created_on)) AS s
       FROM pgboss.job
       WHERE state IN ('completed','failed','cancelled')
         AND start_after IS NOT NULL
         AND created_on IS NOT NULL
       ORDER BY created_on DESC
       LIMIT 1000`,
    );
    for (const attente of attentes) {
      if (attente.s !== null && attente.s !== undefined) {
        this.metricsService.observeSolverQueueWait(Number(attente.s));
      }
    }

    // Durée de résolution : ré-observe les générations TERMINEE (déjà faites
    // dans collecterGenerations, mais avec le label status du solver).
    // Le statut solver n’est pas persisté : reste à alimenter via l’API
    // publique (écart rapporté au clôture).
  }
}
