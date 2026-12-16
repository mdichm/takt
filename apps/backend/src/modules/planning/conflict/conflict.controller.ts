// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import {
  Controller,
  Get,
  Inject,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Param,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { zUuid } from '@takt/contracts';
import { ZodValidation } from '../../common/pipes/zod-validation.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { ConflictService } from './conflict.service';

const ROLES_LECTURE = ['admin', 'gest', 'rdep', 'dir'] as const;

/**
 * Paramètres de lecture des conflits d'une séance projetée sur une version.
 *
 * La projection (`jour`, `creneauDebutId`, `nbCreneaux`) est facultative : sans
 * elle, la lecture porte sur l'ensemble des séances de la version. Une
 * projection partielle est invalide (400).
 */
const zConflitQuery = z
  .object({
    jour: z.coerce.number().int().min(1).max(6).optional(),
    creneauDebutId: zUuid.optional(),
    nbCreneaux: z.coerce.number().int().positive().optional(),
    salleId: zUuid.nullish().optional(),
    enseignantId: zUuid.nullish().optional(),
    groupeId: zUuid.nullish().optional(),
  })
  .superRefine((query, contexte) => {
    const projection = [query.jour, query.creneauDebutId, query.nbCreneaux];
    const fournis = projection.filter((valeur) => valeur !== undefined).length;
    if (fournis !== 0 && fournis !== projection.length) {
      contexte.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Les paramètres jour, creneauDebutId et nbCreneaux sont requis ensemble pour projeter une séance',
        path: ['jour'],
      });
    }
  });

@ApiTags('Conflits')
@ApiBearerAuth()
@Controller('versions')
export class ConflictController {
  constructor(@Inject(ConflictService) private readonly service: ConflictService) {}

  /**
   * Détecte les conflits d'une séance projetée sur une version (GET /api/v1/versions/:id/conflits).
   * Retourne la liste des conflits et un indicateur `bloquant`.
   */
  @Get(':id/conflits')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ROLES_LECTURE)
  @HttpCode(HttpStatus.OK)
  @ZodValidation({
    params: z.object({ id: zUuid }),
    query: zConflitQuery,
  })
  @ApiOperation({ summary: "Détecte les conflits d'une séance sur une version" })
  @ApiResponse({ status: 200, description: 'Liste des conflits détectés' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  async conflits(
    @Param() params: { id: string },
    @Query() query: z.infer<typeof zConflitQuery>,
  ) {
    const { jour, creneauDebutId, nbCreneaux } = query;

    if (jour === undefined || creneauDebutId === undefined || nbCreneaux === undefined) {
      // Lecture au niveau de la version : aucun conflit si la version n'a pas
      // encore de séance (REC-DEMO-02).
      return this.service.listerConflitsVersion(params.id);
    }

    return this.service.detecterConflits({
      versionId: params.id,
      jour,
      creneauDebutId,
      nbCreneaux,
      salleId: query.salleId,
      enseignantId: query.enseignantId,
      groupeId: query.groupeId,
    });
  }
}
