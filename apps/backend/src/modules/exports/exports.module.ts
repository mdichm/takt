// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Global, Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PlanningModule } from '../planning/planning.module';
import { VersionsModule } from '../versions/versions.module';
import { EXPORT_PUBLICATION } from '../common/di/export-publication.token';
import { ExportsPublicationService } from './publication/exports-publication.service';

/**
 * Module de génération asynchrone des exports institutionnels.
 *
 * Déclaré `@Global()` afin que le jeton `EXPORT_PUBLICATION` (lié à
 * `ExportsPublicationService`) soit injectable par le module `versions`
 * via `PublishService`, sans que ce dernier n’ait à importer `exports`
 * (respect de la matrice de dépendances, pas de cycle, GG-13).
 *
 * Dépend uniquement de `common`, `versions`, `planning`, `notifications`.
 */
@Global()
@Module({
  imports: [CommonModule, VersionsModule, PlanningModule, NotificationsModule],
  providers: [
    ExportsPublicationService,
    {
      provide: EXPORT_PUBLICATION,
      useExisting: ExportsPublicationService,
    },
  ],
  exports: [EXPORT_PUBLICATION, ExportsPublicationService],
})
export class ExportsModule {}
