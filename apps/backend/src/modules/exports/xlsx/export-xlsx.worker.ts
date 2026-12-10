// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { STOCKAGE_FICHIERS } from '../../common/di/stockage-fichiers.token';
import { Inject } from '@nestjs/common';
import { PgBossService, type JobPgBoss } from '../../common/queue/pg-boss.service';
import { ExportXlsxService } from './export-xlsx.service';


/**
 * Worker pg-boss v12 pour le traitement asynchrone des jobs d'export XLSX.
 *
 * pg-boss v12 : `work()` reçoit un lot de jobs, pas de `job.done()`.
 * Chaque job contient { exportId, versionId }.
 *
 * Le consommateur s'enregistre sur la connexion pg-boss transverse
 * (`PgBossService`) : il n'a jamais de DATABASE_URL direct (GG-16).
 */
@Injectable()
export class ExportXlsxWorker implements OnModuleInit {
  private readonly logger = new Logger(ExportXlsxWorker.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    // any-justify: stockage mockable en test, typage structurel insuffisant
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Inject(STOCKAGE_FICHIERS) private readonly stockage: any,
    private readonly pgBoss: PgBossService,
    private readonly exportXlsxService: ExportXlsxService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.pgBoss.enregistrerWorker(
      'export.xlsx',
      async (jobs: JobPgBoss[]) => {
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
      },
    );
  }
}
