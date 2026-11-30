// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Global, Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PlanningModule } from '../planning/planning.module';
import { VersionsModule } from '../versions/versions.module';
import { EXPORT_PUBLICATION } from '../common/di/export-publication.token';
import { ExportsPublicationService } from './publication/exports-publication.service';
import { ExportsController } from './exports.controller';
import { ExportDownloadController } from './export-download.controller';
import { ExportsService } from './exports.service';
import { ExportQueueService } from './export-queue.service';
import { ExportXlsxService } from './xlsx/export-xlsx.service';
import { ExportXlsxWorker } from './xlsx/export-xlsx.worker';
import { ExportPdfService } from './pdf/export-pdf.service';
import { ExportPdfWorker } from './pdf/export-pdf.worker';
import { ExportIcsService } from './ics/export-ics.service';
import { ExportIcsWorker } from './ics/export-ics.worker';
import { ExportUrlService } from './export-url.service';

/**
 * Module de génération asynchrone des exports institutionnels.
 *
 * Dépend uniquement de `common`, `versions`, `planning`, `notifications`.
 *
 * Déclaré `@Global()` afin que le jeton `EXPORT_PUBLICATION` (lié à
 * `ExportsPublicationService`) soit injectable par le module `versions`
 * via `PublishService`, sans que ce dernier n’ait à importer `exports`
 * (respect de la matrice de dépendances, pas de cycle, GG-13).
 *
 * Les nouveaux contrôleurs (`exports.controller`, `export-download.controller`)
 * exposent l'API REST /api/v1/exports (GET/POST + telechargement signé).
 */
@Global()
@Module({
  imports: [CommonModule, VersionsModule, PlanningModule, NotificationsModule],
  controllers: [ExportsController, ExportDownloadController],
  providers: [
    ExportsPublicationService,
    ExportsService,
    ExportQueueService,
    ExportXlsxService,
    ExportXlsxWorker,
    ExportPdfService,
    ExportPdfWorker,
    ExportIcsService,
    ExportIcsWorker,
    ExportUrlService,
    {
      provide: EXPORT_PUBLICATION,
      useExisting: ExportsPublicationService,
    },
  ],
  exports: [
    EXPORT_PUBLICATION,
    ExportsPublicationService,
    ExportsService,
    ExportQueueService,
    ExportXlsxService,
    ExportPdfService,
    ExportIcsService,
    ExportUrlService,
  ],
})
export class ExportsModule {}
