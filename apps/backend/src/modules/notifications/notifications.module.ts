// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Global, Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CommonModule } from '../common/common.module';
import { EventsModule } from '../events/events.module';
import { NOTIFICATION_INITIALISATION } from '../common/di/notification-initialisation.token';
import { NOTIFICATION_PUBLICATION } from '../common/di/notification-publication.token';
import { NotificationsService } from './notifications.service';
import { PublicationNotificationService } from './publication/publication-notification.service';
import { UsersModule } from '../users/users.module';

/**
 * Module des notifications in-app et des e-mails institutionnels.
 *
 * Déclaré `@Global()` afin que les jetons `NOTIFICATION_INITIALISATION` et
 * `NOTIFICATION_PUBLICATION` (liés à `NotificationsService` et
 * `PublicationNotificationService`) soient injectables par le module `versions`
 * sans que ce dernier n’ait à importer `notifications` (respect de la matrice
 * de dépendances, pas de cycle).
 *
 * Dépend uniquement de `common`, `audit`, `events`, `users`.
 */
@Global()
@Module({
  imports: [CommonModule, AuditModule, EventsModule, UsersModule],
  providers: [
    NotificationsService,
    PublicationNotificationService,
    {
      provide: NOTIFICATION_INITIALISATION,
      useExisting: NotificationsService,
    },
    {
      provide: NOTIFICATION_PUBLICATION,
      useExisting: PublicationNotificationService,
    },
  ],
  exports: [
    NotificationsService,
    NOTIFICATION_INITIALISATION,
    NOTIFICATION_PUBLICATION,
    PublicationNotificationService,
  ],
})
export class NotificationsModule {}
