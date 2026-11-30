// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger, Inject } from '@nestjs/common';
import { PRISMA } from '../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { CODES_ERREUR_API, ApiError } from '../common/http/api-error';
import {
  type ExportInput,
  type ExportListe,
} from '@takt/contracts';
import { ExportQueueService } from './export-queue.service';
import { ExportXlsxService } from './xlsx/export-xlsx.service';
import { ExportPdfService } from './pdf/export-pdf.service';
import { ExportIcsService } from './ics/export-ics.service';

/**
 * Service d'orchestration des exports.
 *
 * Responsabilités :
 *   1. Liste paginée des exports (filtre optionnel versionId)
 *   2. Lancement d'un export : crée la ligne Export, enfile le job pg-boss,
 *      retourne { exportId, statut } en 202
 *
 * Depends uniquement de common (Prisma) et des services propres au module exports.
 */
@Injectable()
export class ExportsService {
  private readonly logger = new Logger(ExportsService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly exportQueueService: ExportQueueService,
    private readonly exportXlsxService: ExportXlsxService,
    private readonly exportPdfService: ExportPdfService,
    private readonly exportIcsService: ExportIcsService,
  ) {}

  /**
   * Liste paginée des exports.
   * @param query - { page?, pageSize?, versionId? }
   */
  async lister(query: Record<string, string>): Promise<ExportListe> {
    const page = Math.max(1, parseInt(query.page ?? '1', 10) || 1);
    const pageSize = Math.min(
      200,
      Math.max(1, parseInt(query.pageSize ?? '20', 10) || 20),
    );
    const where: Record<string, unknown> = {};
    if (query.versionId) {
      where.versionId = query.versionId;
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.export.findMany({
        where,
        orderBy: { dateGeneration: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          versionId: true,
          format: true,
          cheminFichier: true,
          dateGeneration: true,
        },
      }),
      this.prisma.export.count({ where }),
    ]);

    return {
      items: items.map((item) => {
        const statut = this.exportXlsxService.calculerStatut(
          item.cheminFichier,
          item.dateGeneration,
        );
        return {
          id: item.id,
          versionId: item.versionId,
          format: item.format as 'xlsx' | 'pdf' | 'ics',
          cheminFichier: item.cheminFichier,
          dateGeneration: item.dateGeneration.toISOString(),
          statut,
        };
      }),
      meta: { page, pageSize, total },
    };
  }

  /**
   * Lance un export pour une version.
   * Cree la ligne Export et enfile le job pg-boss (traitement asynchrone).
   * Retourne { exportId, statut } avec statut 'en_cours'.
   */
  async demanderExport(
    corps: ExportInput,
    utilisateurId: string | null,
  ): Promise<{ exportId: string; statut: string }> {
    // Verifier que la version existe et est publiee
    const version = await this.prisma.version.findUnique({
      where: { id: corps.versionId },
      select: { id: true, etat: true },
    });
    if (!version) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Version introuvable');
    }
    if (version.etat !== 'publie') {
      throw new ApiError(
        CODES_ERREUR_API.BAD_REQUEST,
        400,
        `La version ${corps.versionId} n'est pas publiee (etat: ${version.etat})`,
        { versionId: corps.versionId, etat: version.etat },
      );
    }

    // Creer la ligne Export (cheminFichier vide => statut en_cours)
    const exportLigne = await this.prisma.export.create({
      data: {
        versionId: corps.versionId,
        format: corps.format,
        cheminFichier: '',
      },
      select: { id: true },
    });

    // Enfile le job pg-boss selon le format (xlsx et pdf implémentes ; ics a implémenter)
    if (corps.format === 'xlsx') {
      await this.exportQueueService.enfilerExportXlsx({
        exportId: exportLigne.id,
        versionId: corps.versionId,
        utilisateurId: utilisateurId ?? undefined,
      });
    } else if (corps.format === 'pdf') {
      await this.exportQueueService.enfilerExportPdf({
        exportId: exportLigne.id,
        versionId: corps.versionId,
        utilisateurId: utilisateurId ?? undefined,
      });
    } else if (corps.format === 'ics') {
      await this.exportQueueService.enfilerExportIcs({
        exportId: exportLigne.id,
        versionId: corps.versionId,
        utilisateurId: utilisateurId ?? undefined,
      });
    }

    this.logger.log(
      `Export demande : ${exportLigne.id} (format ${corps.format}, version ${corps.versionId})`,
    );

    return {
      exportId: exportLigne.id,
      statut: 'en_cours',
    };
  }
}
