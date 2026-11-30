// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  Res,
  HttpCode,
  HttpStatus,
  NotFoundException,
  ForbiddenException,
  Inject,
} from '@nestjs/common';
// any-justify: réponse HTTP Express non typée (nestjs sans @types/express direct)
import { ApiOperation, ApiResponse, ApiTags, ApiQuery } from '@nestjs/swagger';
import { zExportParams, zExportTokenQuery } from '@takt/contracts';
import { ZodValidation } from '../common/pipes/zod-validation.decorator';
import { PRISMA } from '../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { STOCKAGE_FICHIERS, type ContenuFichier } from '../common/di/stockage-fichiers.token';
import { ExportUrlService } from './export-url.service';
import { SECURITY_EVENT } from '../common/di/security-event.token';
import { ISecurityEventEmitter } from '../common/di/security-event.token';

/**
 * Controleur de telechargement des exports.
 *
 * GET /api/v1/exports/:id/telechargement?token=
 *
 * L'URL est publique (pas de Bearer) : le jeton pre-signe dans la query string
 * porte l'autorisation. Si le jeton est invalide/expiré -> 403.
 * Si l'export est inconnu -> 404.
 *
 * Depends uniquement de common (Prisma, stockage) et de export-url.service.
 */
@ApiTags('Exports')
@Controller('exports')
export class ExportDownloadController {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    // any-justify: stockage injectable par token, mockable en test
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Inject(STOCKAGE_FICHIERS) private readonly stockage: any,
    private readonly exportUrlService: ExportUrlService,
    @Inject(SECURITY_EVENT)
    private readonly securityEvent: ISecurityEventEmitter,
  ) {}

  /** Telechargement d'un export via URL pre-signee. */
  @Get(':id/telechargement')
  @HttpCode(HttpStatus.OK)
  @ZodValidation({ params: zExportParams, query: zExportTokenQuery })
  @ApiOperation({ summary: 'Telechargement d’un export via URL pre-signee' })
  @ApiQuery({ name: 'token', type: String, description: 'Jeton pre-signe (export-download, 24 h)' })
  @ApiResponse({ status: 200, description: 'Fichier XLSX/PDF/ICS' })
  @ApiResponse({ status: 403, description: 'Jeton invalide ou expire' })
  @ApiResponse({ status: 404, description: 'Export introuvable' })
  async telecharger(
    @Param('id') id: string,
    @Query('token') token: string,
    // any-justify: requete Express non typsee (nestjs sans @types/express)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Req() req: any,
    // any-justify: reponse Express non typsee (nestjs sans @types/express)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Res() res: any,
  ): Promise<void> {
    // 1. Verifier le jeton pre-signe
    let exportId: string;
    try {
      const claims = this.exportUrlService.verifier(token);
      exportId = claims.sub;
    } catch {
      throw new ForbiddenException('Jeton de telechargement invalide ou expire');
    }

    // 2. Verifier que l'export correspond et existe
    if (exportId !== id) {
      throw new ForbiddenException('Le jeton ne correspond pas a cet export');
    }

    const exportLigne = await this.prisma.export.findUnique({
      where: { id },
      select: {
        id: true,
        versionId: true,
        format: true,
        cheminFichier: true,
        dateGeneration: true,
      },
    });
    if (!exportLigne) {
      throw new NotFoundException('Export introuvable');
    }

    // 3. Verifier que le fichier est disponible (pas encore genere)
    if (!exportLigne.cheminFichier || exportLigne.cheminFichier.length === 0) {
      throw new NotFoundException('Export pas encore disponible');
    }

    // Evenement de securite : telechargement d'export (EXPORT_DOWNLOAD)
    await this.securityEvent.enregistrer('EXPORT_DOWNLOAD', {
      ip: req.ip,
      userAgent: req.headers?.['user-agent'],
      details: {
        exportId: exportLigne.id,
        versionId: exportLigne.versionId,
        format: exportLigne.format,
        cheminFichier: exportLigne.cheminFichier,
      },
    });

    // 4. Lire le fichier depuis le stockage
    let contenu: ContenuFichier;
    try {
      contenu = await this.stockage.lire(exportLigne.cheminFichier);
    } catch {
      throw new NotFoundException('Fichier d’export introuvable sur le disque');
    }

    // 5. Envoyer le fichier avec les bons headers
    const nomFichier = `export-${exportLigne.versionId}-${exportLigne.format}`;
    res.setHeader('Content-Type', contenu.typeMime);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${nomFichier}.${exportLigne.format}"`,
    );
    res.setHeader('Content-Length', String(contenu.donnees.length));
    res.send(contenu.donnees);
  }
}
