// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable, Logger } from '@nestjs/common';
import { PRISMA } from '../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { EventsHubService } from '../events/events-hub.service';
import { type NotificationParams } from '@takt/contracts';

/** Types d’événements de notification liés à la revalidation ciblée (TAKT-L05-05). */
export const NOTIFICATION_TYPE_REVALIDATION_DEMANDEE = 'REVALIDATION_DEMANDEE';
export const NOTIFICATION_TYPE_REVALIDATION_VALIDEE = 'REVALIDATION_VALIDEE';

/** Type d’événement de création de version initiale (TAKT-L09-05). */
export const NOTIFICATION_TYPE_VERSION_INITIALE = 'VERSION_INITIALE';

/**
 * Service des notifications in-app.
 *
 * Écrit une ligne `Notification` (persistée) et diffuse un événement SSE
 * `notification` vers l’utilisateur cible via l’`EventsHubService`.
 *
 * Le module `notifications` importe `events` (autorisé par
 * `DEPENDANCES_AUTORISEES`) ; aucun import direct de `prisma`/`pg` n’est fait
 * depuis l’extérieur de ce module (GG-16).
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(EventsHubService) private readonly eventsHub: EventsHubService,
  ) {}

  /**
   * Notifie les responsables de département (rdep) actifs d’un département
   * qu’une revalidation de sa répartition est requise.
   *
   * @returns le nombre de notifications créées et les ids des utilisateurs notifiés
   */
  async notifierRevalidationDemandee(
    departementId: string,
    versionId: string,
  ): Promise<{ count: number; utilisateurIds: string[] }> {
    return this.notifierRdepsDepartement(
      departementId,
      NOTIFICATION_TYPE_REVALIDATION_DEMANDEE,
      'Revalidation de la répartition requise',
      `La répartition pédagogique du département doit être revalidée suite à une modification (version ${versionId}).`,
    );
  }

  /**
   * Notifie les responsables de département (rdep) actifs d’un département
   * que sa revalidation a été prise en compte (répartition à nouveau valide).
   *
   * @returns le nombre de notifications créées et les ids des utilisateurs notifiés
   */
  async notifierRevalidationValidee(
    departementId: string,
    versionId: string,
  ): Promise<{ count: number; utilisateurIds: string[] }> {
    return this.notifierRdepsDepartement(
      departementId,
      NOTIFICATION_TYPE_REVALIDATION_VALIDEE,
      'Revalidation de la répartition effectuée',
      `La répartition pédagogique du département a été revalidée (version ${versionId}).`,
    );
  }

  /**
   * Crée une notification `type` pour chaque rdep actif du département et la
   * diffuse en SSE vers chacun.
   */
  private async notifierRdepsDepartement(
    departementId: string,
    type: string,
    titre: string,
    message: string,
  ): Promise<{ count: number; utilisateurIds: string[] }> {
    const rdeps = await this.prisma.utilisateur.findMany({
      where: {
        departementId,
        estActif: true,
        role: { code: 'rdep' },
      },
      select: { id: true },
    });

    const utilisateurIds: string[] = [];
    for (const rdep of rdeps) {
      const notification = await this.prisma.notification.create({
        data: { utilisateurId: rdep.id, type, titre, message },
      });

      this.eventsHub.publier(rdep.id, {
        type: 'notification',
        notificationId: notification.id,
        titre,
        message,
      });

      utilisateurIds.push(rdep.id);
    }

    this.logger.log(
      `Notification ${type} : ${utilisateurIds.length} utilisateur(s) notifie(s) pour le departement ${departementId}`,
    );

    return { count: utilisateurIds.length, utilisateurIds };
  }

  /**
   * Crée une notification générique pour un utilisateur et la diffuse en SSE.
   */
  async creerNotification(utilisateurId: string, type: string, titre: string, message: string) {
    const notification = await this.prisma.notification.create({
      data: { utilisateurId, type, titre, message },
    });

    this.eventsHub.publier(utilisateurId, {
      type: 'notification',
      notificationId: notification.id,
      titre,
      message,
    });

    return notification;
  }

  /**
   * Notifie tous les responsables de département (rdep) actifs qu’une nouvelle
   * version initiale a été créée pour un semestre (TAKT-L09-05).
   *
   * Implémente `INotificationInitialisation.notifierCreationVersion`.
   */
  async notifierRdepsTousDepartements(
    versionId: string,
    semestreId: string,
    anneeId: string,
  ): Promise<{ count: number; utilisateurIds: string[] }> {
    const rdeps = await this.prisma.utilisateur.findMany({
      where: {
        estActif: true,
        role: { code: 'rdep' },
      },
      select: { id: true },
    });

    const utilisateurIds: string[] = [];
    for (const rdep of rdeps) {
      const notification = await this.prisma.notification.create({
        data: {
          utilisateurId: rdep.id,
          type: NOTIFICATION_TYPE_VERSION_INITIALE,
          titre: 'Nouvelle version initiale créée',
          message: `Une version initiale a été créée pour le semestre ${semestreId} (année ${anneeId}). Saisie de répartition à prévoir.`,
        },
      });

      this.eventsHub.publier(rdep.id, {
        type: 'notification',
        notificationId: notification.id,
        titre: 'Nouvelle version initiale créée',
        message: `Une version initiale a été créée pour le semestre ${semestreId}.`,
      });

      utilisateurIds.push(rdep.id);
    }

    this.logger.log(
      `Notification ${NOTIFICATION_TYPE_VERSION_INITIALE} : ${utilisateurIds.length} utilisateur(s) notifie(s)`,
    );

    return { count: utilisateurIds.length, utilisateurIds };
  }

  /* ------------------------------------------------------------------ */
  /* Gestion des notifications (liste, lecture) — TAKT-L10-05           */
  /* ------------------------------------------------------------------ */

  /**
   * Liste paginée des notifications d'un utilisateur.
   */
  async listerNotifications(
    utilisateurId: string,
    params: NotificationParams,
  ): Promise<{ data: unknown[]; meta: { page: number; pageSize: number; total: number } }> {
    const where: Record<string, unknown> = { utilisateurId };
    if (params.lue !== undefined) where.lue = params.lue;
    if (params.type) where.type = params.type;

    const page = Math.max(params.page ?? 1, 1);
    const pageSize = Math.min(Math.max(params.pageSize ?? 20, 1), 100);
    const skip = (page - 1) * pageSize;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        select: {
          id: true,
          utilisateurId: true,
          type: true,
          titre: true,
          message: true,
          lue: true,
          luAt: true,
          payload: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      data,
      meta: { page, pageSize, total },
    };
  }

  /**
   * Marque une notification comme lue (ou non lue).
   * Retourne false si la notification n'appartient pas à l'utilisateur.
   */
  async marquerLue(
    notificationId: string,
    utilisateurId: string,
    lue: boolean,
  ): Promise<boolean> {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notification || notification.utilisateurId !== utilisateurId) {
      return false;
    }

    await this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        lue,
        luAt: lue ? new Date() : null,
      },
    });

    return true;
  }

  /**
   * Marque toutes les notifications non lues d'un utilisateur comme lues.
   * Retourne le nombre de notifications marquees.
   */
  async marquerToutesLues(utilisateurId: string): Promise<number> {
    const resultat = await this.prisma.notification.updateMany({
      where: { utilisateurId, lue: false },
      data: { lue: true, luAt: new Date() },
    });
    return resultat.count;
  }
}
