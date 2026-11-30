// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
/* eslint-disable @typescript-eslint/no-explicit-any */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PGBOSS } from '../common/di/boss.token';
import { Inject } from '@nestjs/common';
import {
  QUEUE_EXPORT_XLSX,
  QUEUE_EXPORT_PDF,
  QUEUE_EXPORT_ICS,
} from './queues';

/**
 * Service de file d'attente dedie au module exports.
 *
 * Cree les files pg-boss export.xlsx / export.pdf / export.ics et propose
 * l'enfilement de jobs. Le consommateur (worker) est demarre par ExportXlsxWorker
 * via OnModuleInit. Ce service contourne PgBossService.initialiser() qui n'est
 * jamais appele dans le flux courant.
 */
@Injectable()
export class ExportQueueService implements OnModuleInit {
  private readonly logger = new Logger(ExportQueueService.name);
  private boss: any = null;

  constructor(
      @Inject(PGBOSS) private readonly pgBoss: any,
    private readonly config: ConfigService,
  ) {
    this.boss = pgBoss;
  }

  async onModuleInit(): Promise<void> {
    if (!this.boss) {
      this.logger.warn('pg-boss non disponible : files exports non crees');
      return;
    }

    const files = [QUEUE_EXPORT_XLSX, QUEUE_EXPORT_PDF, QUEUE_EXPORT_ICS];
    for (const nom of files) {
      try {
        // any-justify: pg-boss est ESM, pas de typage statique
        await this.boss.createQueue(nom);
        this.logger.log(`File pg-boss creee/verifiee : ${nom}`);
      } catch (err) {
        this.logger.warn(
          `Impossible de creer la file ${nom}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  /**
   * Enfile un job d'export XLSX.
   */
  async enfilerExportXlsx(donnees: {
    exportId: string;
    versionId: string;
    utilisateurId?: string;
  }): Promise<string> {
    if (!this.boss) {
      this.logger.warn('pg-boss non disponible : job export.xlsx non enfile');
      return '';
    }

    const id = await this.boss.send(QUEUE_EXPORT_XLSX, donnees, {
      retryLimit: 3,
      retryBackoff: true,
      expireInSeconds: 3600,
    });
    this.logger.log(`Job export.xlsx enfile : ${id} (export ${donnees.exportId})`);
    return id as string;
  }

  /** Enfile un job d'export PDF. */
  async enfilerExportPdf(donnees: {
    exportId: string;
    versionId: string;
    utilisateurId?: string;
  }): Promise<string> {
    if (!this.boss) {
      this.logger.warn('pg-boss non disponible : job export.pdf non enfile');
      return '';
    }

    const id = await this.boss.send(QUEUE_EXPORT_PDF, donnees, {
      retryLimit: 3,
      retryBackoff: true,
      expireInSeconds: 3600,
    });
    this.logger.log(`Job export.pdf enfile : ${id} (export ${donnees.exportId})`);
    return id as string;
  }

  /** Enfile un job d'export ICS. */
  async enfilerExportIcs(donnees: {
    exportId: string;
    versionId: string;
    utilisateurId?: string;
  }): Promise<string> {
    if (!this.boss) {
      this.logger.warn('pg-boss non disponible : job export.ics non enfile');
      return '';
    }

    const id = await this.boss.send(QUEUE_EXPORT_ICS, donnees, {
      retryLimit: 3,
      retryBackoff: true,
      expireInSeconds: 3600,
    });
    this.logger.log(`Job export.ics enfile : ${id} (export ${donnees.exportId})`);
    return id as string;
  }

  get estPret(): boolean {
    return this.boss !== null;
  }
}
