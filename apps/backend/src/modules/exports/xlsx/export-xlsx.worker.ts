// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { STOCKAGE_FICHIERS } from '../../common/di/stockage-fichiers.token';
import { Inject } from '@nestjs/common';
import { PGBOSS } from '../../common/di/boss.token';
import { ExportXlsxService } from './export-xlsx.service';


/**
 * Worker pg-boss v12 pour le traitement asynchrone des jobs d'export XLSX.
 *
 * pg-boss v12 : work() reçoit un tableau de jobs, pas de job.done().
 * Chaque job contient { exportId, versionId }.
 *
 * Le worker est demarre par ExportQueueService (consommateur dedie au module exports).
 * Il n'a jamais de DATABASE_URL direct (GG-16) : il recoit le client pg-boss via DI.
 */
@Injectable()
export class ExportXlsxWorker implements OnModuleInit {
  private readonly logger = new Logger(ExportXlsxWorker.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    // any-justify: stockage mockable en test, typage structurel insuffisant
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Inject(STOCKAGE_FICHIERS) private readonly stockage: any,
    // any-justify: pg-boss est ESM, pas de typage statique
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Inject(PGBOSS) private readonly boss: any,
    private readonly exportXlsxService: ExportXlsxService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (!this.boss) {
      this.logger.warn('pg-boss non disponible : worker XLSX non demarre');
      return;
    }

    // any-justify: pg-boss v12 work() recoit un tableau de jobs
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.boss.work('export.xlsx', async (jobs: any[]) => {
      for (const job of jobs) {
        try {
          const { exportId, versionId, utilisateurId } = job.data as {
            exportId: string;
            versionId: string;
            utilisateurId?: string;
          };

          this.logger.log(`Traitement job export.xlsx : ${exportId}`);

          await this.exportXlsxService.generer(
            exportId,
            versionId,
            utilisateurId ?? null,
          );
        } catch (err) {
          this.logger.error(
            `Echec job export.xlsx ${job.id}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    });

    this.logger.log('Worker export.xlsx demarre (pg-boss v12)');
  }
}
