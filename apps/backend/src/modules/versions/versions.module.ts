// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CommonModule } from '../common/common.module';
import { InitialisationModule } from './initialisation/initialisation.module';
import { ReferentielsModule } from '../referentiels/referentiels.module';
import { VersionsController } from './versions.controller';
import { VersionsService } from './versions.service';
import { WorkflowService } from './workflow/workflow.service';
import { PublishService } from './workflow/publish';
import { VersionDuplicateService } from './duplicate';
import { SnapshotModule } from './snapshot/snapshot.module';

/** Module du cycle de vie des versions de planning. */
@Module({
  imports: [CommonModule, ReferentielsModule, AuditModule, InitialisationModule, SnapshotModule],
  controllers: [VersionsController],
  providers: [VersionsService, WorkflowService, PublishService, VersionDuplicateService],
  exports: [VersionsService, WorkflowService, PublishService, VersionDuplicateService, SnapshotModule, InitialisationModule],
})
export class VersionsModule {}
