// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { EventsHubService } from '../../events/events-hub.service';
import { PgBossService } from '../../common/queue/pg-boss.service';
import { type INotificationPublication } from '../../common/di/notification-publication.token';
import { type EvenementApplicatif } from '@takt/contracts';
import { QUEUE_EMAIL_SEND } from '../queues';

/**
 * Service de notification et diffusion SSE d’une publication de version.
 *
 * Implémente `INotificationPublication` (jeton DI dans `common`) afin que le
 * module `versions` puisse notifier sans importer `notifications` (pas de
 * cycle, GG-13).
 *
 * À la publication d’une version :
 *   1. Crée une notification `VERSION_PUBLIEE` pour chaque partie prenante
 *      (gest, dir, rdep actifs)
 *   2. Diffuse un SSE `notification` vers chaque partie prenante
 *   3. Diffuse un SSE `version.published` (événement temps réel de publication)
 *   4. Enfile 1 job pg-boss `email.send` (email institutionnel)
 */
@Injectable()
export class PublicationNotificationService implements INotificationPublication {
  private readonly logger = new Logger(PublicationNotificationService.name);

  private static readonly TYPE_PUBLICATION = 'VERSION_PUBLIEE';
  private static readonly ROLES_NOTIFIES = ['gest', 'dir', 'rdep'];

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Optional()
    private readonly eventsHub: EventsHubService | null,
    @Optional()
    private readonly pgBossService: PgBossService | null,
  ) {}

  async publier(
    versionId: string,
    utilisateurId: string,
    semestreId: string,
    anneeId: string,
    datePublication: Date,
  ): Promise<{ notificationIds: string[] }> {
    const notificationIds: string[] = [];

    // 1. Parties prenantes à notifier
    const partiesPrenantes = await this.prisma.utilisateur.findMany({
      where: {
        estActif: true,
        role: { code: { in: PublicationNotificationService.ROLES_NOTIFIES } },
      },
      select: { id: true },
    });

    const titre = 'Version publiée';
    const message = `La version ${versionId} du semestre ${semestreId} a été publiée et est désormais immuable.`;

    for (const partie of partiesPrenantes) {
      const notification = await this.prisma.notification.create({
        data: {
          utilisateurId: partie.id,
          type: PublicationNotificationService.TYPE_PUBLICATION,
          titre,
          message,
        },
      });
      notificationIds.push(notification.id);

      // 2. SSE `notification` vers le destinataire
      if (this.eventsHub) {
        this.eventsHub.publier(partie.id, {
          type: 'notification',
          notificationId: notification.id,
          titre,
          message,
        } as unknown as EvenementApplicatif);
      }

      // 3. SSE `version.published` vers le destinataire
      if (this.eventsHub) {
        this.eventsHub.publier(partie.id, {
          type: 'version.published',
          versionId,
          semestreId,
          anneeId,
          datePublication: datePublication.toISOString(),
        } as unknown as EvenementApplicatif);
      }
    }

    // 4. Job pg-boss email.send (un seul email pour tous les destinataires)
    if (this.pgBossService) {
      await this.pgBossService.envoyer(QUEUE_EMAIL_SEND, {
        versionId,
        utilisateurId,
        semestreId,
        anneeId,
        datePublication: datePublication.toISOString(),
        destinataires: partiesPrenantes.map((p) => p.id),
      });
    } else {
      this.logger.warn(
        `pg-boss non disponible : job email.send ignoré pour la version ${versionId}`,
      );
    }

    this.logger.log(
      `Publication ${versionId} : ${notificationIds.length} notification(s), 1 job email.send`,
    );

    return { notificationIds };
  }
}
