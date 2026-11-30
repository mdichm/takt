// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { ZodValidation } from '../common/pipes/zod-validation.decorator';
import { CODES_ERREUR_API, ApiError } from '../common/http/api-error';
import { NotificationsService } from './notifications.service';
import {
  zNotificationParams,
  zNotificationId,
  zNotificationLue,
  type NotificationParams,
  type NotificationLue,
} from '@takt/contracts';

interface RequeteAvecUtilisateur {
  user?: { sub: string };
  departementIds?: string[];
}

/**
 * Contrôleur des notifications in-app de l'utilisateur connecté.
 *
 * Endpoints :
 *   GET    /notifications          — liste paginée des notifications
 *   PATCH  /notifications/:id/lue  — marquer une notification lue/non lue
 *   PATCH  /notifications/lu-tout  — marquer toutes les notifications lues
 *
 * Toutes les routes sont authentifiées (JWT) et ouvertes à tous les rôles
 * (les notifications sont personnelles : un utilisateur ne voit que les siennes).
 */
@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'gest', 'rdep', 'dir')
@Controller('notifications')
export class NotificationsController {
  constructor(
    @Inject(NotificationsService)
    private readonly service: NotificationsService,
  ) {}

  /** Liste paginée des notifications de l'utilisateur connecté. */
  @Get()
  @HttpCode(HttpStatus.OK)
  @ZodValidation({ query: zNotificationParams })
  @ApiOperation({ summary: 'Liste paginée des notifications de l’utilisateur' })
  @ApiResponse({ status: 200, description: 'Page de notifications' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  async lister(
    @Req() req: RequeteAvecUtilisateur,
    @Query() params: NotificationParams,
  ): Promise<unknown> {
    const utilisateurId = req.user!.sub;
    return this.service.listerNotifications(utilisateurId, params);
  }

  /** Marque une notification comme lue (ou non lue). */
  @Patch(':id/lue')
  @HttpCode(HttpStatus.OK)
  @ZodValidation({ params: zNotificationId, body: zNotificationLue })
  @ApiOperation({ summary: 'Marque une notification lue / non lue' })
  @ApiResponse({ status: 200, description: 'Notification mise à jour' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  @ApiResponse({ status: 404, description: 'Notification introuvable' })
  async marquerLue(
    @Req() req: RequeteAvecUtilisateur,
    @Param('id') id: string,
    @Body() donnees: NotificationLue,
  ): Promise<{ marquee: boolean }> {
    const utilisateurId = req.user!.sub;
    const marquee = await this.service.marquerLue(id, utilisateurId, donnees.lue);
    if (!marquee) {
      throw new ApiError(
        CODES_ERREUR_API.NOT_FOUND,
        404,
        'Notification introuvable',
      );
    }
    return { marquee: true };
  }

  /** Marque toutes les notifications non lues de l'utilisateur comme lues. */
  @Patch('lu-tout')
  @HttpCode(HttpStatus.OK)
  @ZodValidation({ body: zNotificationLue })
  @ApiOperation({ summary: 'Marque toutes les notifications comme lues' })
  @ApiResponse({ status: 200, description: 'Nombre de notifications marquées' })
  @ApiResponse({ status: 401, description: 'Non authentifié' })
  @ApiResponse({ status: 403, description: 'Interdit' })
  async marquerToutesLues(
    @Req() req: RequeteAvecUtilisateur,
    @Body() _donnees: NotificationLue,
  ): Promise<{ count: number }> {
    void _donnees;
    const utilisateurId = req.user!.sub;
    const count = await this.service.marquerToutesLues(utilisateurId);
    return { count };
  }
}