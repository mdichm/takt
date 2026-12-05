// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  zVersion,
  zVersionList,
  zVersionParams,
  zTransition,
  zDuplicationVersion,
  type VersionInput,
  type DuplicationVersion,
  type VersionListFilters,
  type VersionParams,
  type TransitionInput,
  type ActionTransition,
  type RoleCode,
} from '@takt/contracts';
import { ZodValidation } from '../common/pipes/zod-validation.decorator';
import { ZodQueryPipe } from '../common/pipes/zod-validation.pipe';
import { VersionsService } from './versions.service';
import { VersionDuplicateService } from './duplicate';
import { WorkflowService } from './workflow/workflow.service';

import { JwtAuthGuard, UtilisateurConnecte } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { DepartmentScopeGuard } from '../common/guards/department-scope.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { DepartmentScope } from '../common/decorators/department-scope.decorator';

interface RequeteAvecUtilisateur {
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  user?: UtilisateurConnecte;
  departementIds?: string[];
}

@ApiTags('Versions')
@ApiBearerAuth()
@Controller('versions')
export class VersionsController {
  constructor(
    @Inject(VersionsService) private readonly versionsService: VersionsService,
    @Inject(WorkflowService) private readonly workflowService: WorkflowService,
    @Inject(VersionDuplicateService)
    private readonly versionDuplicateService: VersionDuplicateService,
  ) {}

  /** Liste paginée des versions (GET /api/v1/versions). */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard, DepartmentScopeGuard)
  @Roles('admin', 'gest', 'rdep', 'dir')
  @DepartmentScope()
  @HttpCode(HttpStatus.OK)
  @ZodValidation({ query: zVersionList })
  @ApiOperation({ summary: 'Liste paginée des versions de planning' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Numéro de page (défaut 1)' })
  @ApiQuery({ name: 'pageSize', required: false, type: Number, description: 'Taille de page (défaut 20)' })
  @ApiQuery({ name: 'search', required: false, type: String, description: 'Recherche textuelle' })
  @ApiQuery({ name: 'sort', required: false, type: String, description: 'Champ de tri (etat, createdAt, updatedAt)' })
  @ApiQuery({ name: 'direction', required: false, enum: ['asc', 'desc'], description: 'Direction de tri' })
  @ApiQuery({ name: 'etat', required: false, enum: ['initial', 'rep_pedag', 'brouillon', 'generation', 'edition', 'valid_pedag', 'valid_dir', 'valide', 'publie', 'archive'], description: 'Filtre par état de version' })
  @ApiQuery({ name: 'semestreId', required: false, type: String, description: 'Filtre par semestre' })
  @ApiQuery({ name: 'departementId', required: false, type: String, description: 'Filtre par département (périmètre rdep)' })
  @ApiResponse({ status: 200, description: 'Liste des versions' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  async list(
    @Query(new ZodQueryPipe(zVersionList)) query: VersionListFilters,
    @Req() req: RequeteAvecUtilisateur,
  ): Promise<unknown> {
    return this.versionsService.lister(query, req.departementIds ?? []);
  }

  /** Récupère une version par son ID (GET /api/v1/versions/:id). */
  @Get(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'gest', 'rdep', 'dir')
  @HttpCode(HttpStatus.OK)
  @ZodValidation({ params: zVersionParams })
  @ApiOperation({ summary: 'Détail d’une version' })
  @ApiResponse({ status: 200, description: 'Version trouvée' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  @ApiResponse({ status: 404, description: 'Version introuvable' })
  async getOne(@Param() params: VersionParams): Promise<unknown> {
    return this.versionsService.obtenir(params);
  }

  /** Crée une version (POST /api/v1/versions). */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'gest')
  @HttpCode(HttpStatus.CREATED)
  @ZodValidation({ body: zVersion })
  @ApiOperation({ summary: 'Crée une version de planning' })
  @ApiResponse({ status: 201, description: 'Version créée' })
  @ApiResponse({ status: 400, description: 'Requête invalide' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  @ApiResponse({ status: 409, description: 'Conflit (version publiée déjà existante)' })
  async create(
    @Body() corps: VersionInput,
    @Req() req: RequeteAvecUtilisateur,
  ): Promise<unknown> {
    return this.versionsService.creer(corps, req.user!.sub);
  }

  /** Duplique une version archivée (POST /api/v1/versions/:id/dupliquer). */
  @Post(':id/dupliquer')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'gest')
  @HttpCode(HttpStatus.CREATED)
  @ZodValidation({ params: zVersionParams })
  @ZodValidation({ body: zDuplicationVersion.partial() })
  @ApiOperation({ summary: 'Duplique une version archivee' })
  @ApiResponse({ status: 201, description: 'Version dupliquee' })
  @ApiResponse({ status: 400, description: 'Requête invalide' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  @ApiResponse({ status: 404, description: 'Version introuvable' })
  @ApiResponse({ status: 409, description: 'Conflit (source non archivee ou publiee deja existante)' })
  async dupliquer(
    @Param() params: VersionParams,
    @Body() corps: Partial<DuplicationVersion>,
    @Req() req: RequeteAvecUtilisateur,
  ): Promise<unknown> {
    // Aucun champ de cible fourni : comportement historique (même semestre, version vide)
    const cible = corps && Object.keys(corps).length > 0 ? (corps as DuplicationVersion) : undefined;
    return this.versionsService.dupliquer(params.id, req.user!.sub, cible);
  }

  /** Aperçu du volume à dupliquer (GET /api/v1/versions/:id/dupliquer/apercu). */
  @Get(':id/dupliquer/apercu')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'gest')
  @HttpCode(HttpStatus.OK)
  @ZodValidation({ params: zVersionParams })
  @ApiOperation({ summary: 'Aperçu du volume à dupliquer pour une version archivée' })
  @ApiResponse({ status: 200, description: 'Aperçu du volume à dupliquer' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  @ApiResponse({ status: 404, description: 'Version introuvable' })
  @ApiResponse({ status: 409, description: 'Conflit (source non archivée)' })
  async apercu(@Param() params: VersionParams): Promise<unknown> {
    return this.versionDuplicateService.apercu(params.id);
  }

  /** Transition d’état d’une version (POST /api/v1/versions/:id/transition). */
  @Post(':id/transition')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'gest', 'rdep', 'dir')
  @HttpCode(HttpStatus.OK)
  @ZodValidation({ params: zVersionParams, body: zTransition })
  @ApiOperation({ summary: 'Transition d’état d’une version de planning' })
  @ApiResponse({ status: 200, description: 'Transition appliquée' })
  @ApiResponse({ status: 400, description: 'Motif manquant pour un rejet' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Rôle non autorisé pour cette transition' })
  @ApiResponse({ status: 404, description: 'Version introuvable' })
  @ApiResponse({
    status: 409,
    description: 'Transition interdite depuis l’état courant (liste des transitions possibles)',
  })
  async transitionner(
    @Param() params: VersionParams,
    @Body() corps: TransitionInput,
    @Req() req: RequeteAvecUtilisateur,
  ): Promise<unknown> {
    const utilisateur = req.user!;
    return this.workflowService.transitionner(
      params.id,
      corps.action as ActionTransition,
      utilisateur.role as RoleCode,
      {
        motif: corps.motif,
        typeMotif: corps.typeMotif,
      },
      utilisateur.sub,
    );
  }
}