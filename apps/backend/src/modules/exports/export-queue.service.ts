// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PgBossService } from '../common/queue/pg-boss.service';
import {
  QUEUE_EXPORT_XLSX,
  QUEUE_EXPORT_PDF,
  QUEUE_EXPORT_ICS,
  QUEUE_PAR_FORMAT,
  type FormatExport,
} from './queues';

/**
 * Service de file d'attente dédié au module exports.
 *
 * Crée les files pg-boss `export.xlsx` / `export.pdf` / `export.ics` et
 * propose l'enfilement de jobs. La connexion pg-boss est détenue par le
 * `PgBossService` transverse : ce service ne possède donc plus son propre
 * client (ce qui expliquait les workers jamais démarrés en recette).
 */
@Injectable()
export class ExportQueueService implements OnModuleInit {
  private readonly logger = new Logger(ExportQueueService.name);

  constructor(private readonly pgBoss: PgBossService) {}

  async onModuleInit(): Promise<void> {
    for (const nom of [
      QUEUE_EXPORT_XLSX,
      QUEUE_EXPORT_PDF,
      QUEUE_EXPORT_ICS,
    ]) {
      await this.pgBoss.creerFile(nom);
    }
  }

  /**
   * Enfile un job d'export pour le format demandé.
   *
   * @param format - Format d'export (xlsx, pdf ou ics)
   * @param donnees - Identifiants de l'export et de la version traitée
   */
  async enfilerExport(
    format: FormatExport,
    donnees: {
      exportId: string;
      versionId: string;
      utilisateurId?: string;
    },
  ): Promise<string> {
    const file = QUEUE_PAR_FORMAT[format];
    const id = await this.pgBoss.envoyer(
      file,
      { ...donnees, format },
      {
        retryLimit: 3,
        retryBackoff: true,
        expireInSeconds: 3600,
      },
    );
    this.logger.log(
      `Job ${file} enfilé : ${id || '(non envoyé)'} (export ${donnees.exportId})`,
    );
    return id;
  }

  /**
   * Enfile un job d'export XLSX.
   */
  async enfilerExportXlsx(donnees: {
    exportId: string;
    versionId: string;
    utilisateurId?: string;
  }): Promise<string> {
    return this.enfilerExport('xlsx', donnees);
  }

  /** Enfile un job d'export PDF. */
  async enfilerExportPdf(donnees: {
    exportId: string;
    versionId: string;
    utilisateurId?: string;
  }): Promise<string> {
    return this.enfilerExport('pdf', donnees);
  }

  /** Enfile un job d'export ICS. */
  async enfilerExportIcs(donnees: {
    exportId: string;
    versionId: string;
    utilisateurId?: string;
  }): Promise<string> {
    return this.enfilerExport('ics', donnees);
  }

  get estPret(): boolean {
    return this.pgBoss.estPret;
  }
}
