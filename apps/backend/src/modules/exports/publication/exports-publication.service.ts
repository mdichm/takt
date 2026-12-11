// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { PgBossService } from '../../common/queue/pg-boss.service';
import { type IExportPublication } from '../../common/di/export-publication.token';
import { QUEUE_PAR_FORMAT } from '../queues';

/**
 * Service de publication d’exports liés à une version.
 *
 * Implémente `IExportPublication` (jeton DI dans `common`) afin que le module
 * `versions` puisse déclencher des exports sans importer `exports` (pas de cycle,
 * GG-13).
 *
 * Deux responsabilités :
 *   1. `creerDemandesExport(tx, versionId, formats)` — crée les lignes `Export`
 *      dans une transaction Prisma (appelé par `PublishService`)
 *   2. `enfilerJobsExport(exportIds, formats)` — enfile les jobs pg-boss
 *      (appelé après commit par `PublishService`)
 */
@Injectable()
export class ExportsPublicationService implements IExportPublication {
  private readonly logger = new Logger(ExportsPublicationService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Optional()
    private readonly pgBossService: PgBossService | null,
  ) {}

  async creerDemandesExport(
    tx: PrismaClient,
    versionId: string,
    formats: readonly string[],
  ): Promise<{ exportIds: string[] }> {
    const exportIds: string[] = [];
    for (const format of formats) {
      const exportLigne = await tx.export.create({
        data: { versionId, format, cheminFichier: '' },
        select: { id: true },
      });
      exportIds.push(exportLigne.id);
    }

    this.logger.log(
      `${exportIds.length} demande(s) d'export créée(s) pour la version ${versionId}`,
    );
    return { exportIds };
  }

  async enfilerJobsExport(
    exportIds: string[],
    formats: readonly string[],
    versionId: string,
  ): Promise<{ jobIds: string[] }> {
    const jobIds: string[] = [];

    if (!this.pgBossService) {
      this.logger.warn(
        `pg-boss non disponible : ${exportIds.length} job(s) d'export non enfilé(s)`,
      );
      return { jobIds };
    }

    for (let i = 0; i < formats.length; i++) {
      const format = formats[i];
      const exportId = exportIds[i];
      const queue = QUEUE_PAR_FORMAT[format as keyof typeof QUEUE_PAR_FORMAT];
      if (!queue) continue;

      const id = await this.pgBossService.envoyer(queue, {
        exportId,
        versionId,
        format,
      });
      jobIds.push(id);
    }

    this.logger.log(`${jobIds.length} job(s) d'export enfilé(s)`);
    return { jobIds };
  }
}

