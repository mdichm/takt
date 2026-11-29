// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import {
  Body,
  Controller,
  Get,
  Post,
  HttpCode,
  HttpStatus,
  Inject,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags, ApiQuery } from '@nestjs/swagger';
import {
  zExport,
  type ExportInput,
  type ExportListe,
} from '@takt/contracts';
import { ZodValidation } from '../common/pipes/zod-validation.decorator';
import { JwtAuthGuard, UtilisateurConnecte } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { ExportsService } from './exports.service';

interface RequeteAvecUtilisateur {
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  user?: UtilisateurConnecte;
}

/**
 * Controleur des exports.
 *
 * GET    /api/v1/exports          - Liste paginée (filtre optionnel versionId)
 * POST   /api/v1/exports          - Lancement d'un export (202)
 *
 * Depends uniquement de common (guards) et du service exports.service.
 */
@ApiTags('Exports')
@ApiBearerAuth()
@Controller('exports')
export class ExportsController {
  constructor(
    @Inject(ExportsService) private readonly exportsService: ExportsService,
  ) {}

  /** Liste paginée des exports (filtre optionnel ?versionId=). */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'gest', 'rdep', 'dir')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Liste paginée des exports' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({ name: 'versionId', required: false, type: String, description: 'Filtrer par version' })
  @ApiResponse({ status: 200, description: 'Liste des exports' })
  @ApiResponse({ status: 401, description: 'Non authentifie' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  async lister(
    @Req() req: RequeteAvecUtilisateur,
  ): Promise<ExportListe> {
    const query = (req.query ?? {}) as Record<string, string>;
    return this.exportsService.lister(query);
  }

  /** Lancement d'un export (202 Accepted - traitement asynchrone). */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'gest')
  @HttpCode(HttpStatus.ACCEPTED)
  @ZodValidation({ body: zExport })
  @ApiOperation({ summary: 'Lancement d’un export (XLSX/PDF/ICS)' })
  @ApiResponse({ status: 202, description: 'Export lance (traitement asynchrone)' })
  @ApiResponse({ status: 400, description: 'Requête invalide' })
  @ApiResponse({ status: 401, description: 'Non authentifie' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  @ApiResponse({ status: 404, description: 'Version introuvable ou non publiee' })
  async demander(
    @Body() corps: ExportInput,
    @Req() req: RequeteAvecUtilisateur,
  ): Promise<{ exportId: string; statut: string }> {
    const utilisateurId = req.user?.sub ?? null;
    return this.exportsService.demanderExport(corps, utilisateurId);
  }
}
