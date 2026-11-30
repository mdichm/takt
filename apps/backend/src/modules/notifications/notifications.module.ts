// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Global, Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CommonModule } from '../common/common.module';
import { EventsModule } from '../events/events.module';
import { NOTIFICATION_INITIALISATION } from '../common/di/notification-initialisation.token';
import { NOTIFICATION_PUBLICATION } from '../common/di/notification-publication.token';
import { SMTP_TRANSPORT, SmtpTransportFactory } from './email/transport-smtp.token';
import { EmailQueueService } from './email/email-queue.service';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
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
    NotificationsController,
    PublicationNotificationService,
    {
      provide: NOTIFICATION_INITIALISATION,
      useExisting: NotificationsService,
    },
    {
      provide: NOTIFICATION_PUBLICATION,
      useExisting: PublicationNotificationService,
    },
    // Transport SMTP (fournit une instance via SmtpTransportFactory)
    SmtpTransportFactory,
    {
      provide: SMTP_TRANSPORT,
      useFactory: (factory: SmtpTransportFactory) => factory.creer(),
      inject: [SmtpTransportFactory],
    },
    // File pg-boss + consommateur pour les jobs email.send
    EmailQueueService,
  ],
  exports: [
    NotificationsService,
    NotificationsController,
    NOTIFICATION_INITIALISATION,
    NOTIFICATION_PUBLICATION,
    PublicationNotificationService,
    SMTP_TRANSPORT,
    EmailQueueService,
  ],
})
export class NotificationsModule {}
