// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CommonModule } from '../common/common.module';
import { EventsModule } from '../events/events.module';
import { PlanningModule } from '../planning/planning.module';
import { ReferentielsModule } from '../referentiels/referentiels.module';
import { VersionsModule } from '../versions/versions.module';
import { DerivedFileModule } from './derived-file/derived-file.module';
import { GenerationsController } from './generations.controller';
import { GenerationsService } from './generations.service';
import { PreconditionsModule } from './preconditions/preconditions.module';
import { BossQueueService } from './worker/boss-queue.service';
import { GenerationWorkerService } from './worker/generation-worker.service';
import { SolveurClientAdapter } from './worker/solver-client.adapter';
import { SOLVEUR } from '../common/di/solveur.token';
import { SelectionModule } from './selection/selection.module';

/** Module de préparation et d’exécution des générations de scénarios. */
@Module({
  imports: [
    CommonModule,
    ReferentielsModule,
    VersionsModule,
    PlanningModule,
    PreconditionsModule,
    DerivedFileModule,
    EventsModule,
    AuditModule,
    SelectionModule,
  ],
  providers: [
    BossQueueService,
    GenerationWorkerService,
    GenerationsService,
    SolveurClientAdapter,
    { provide: SOLVEUR, useExisting: SolveurClientAdapter },
  ],
  controllers: [GenerationsController],
  exports: [GenerationsService],
})
export class GenerationModule {}

