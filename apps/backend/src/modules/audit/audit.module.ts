// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Global, Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
import { AuditService } from './audit.service';
import { AuditReadService } from './read/audit-read.service';
import { AuditReadController } from './read/audit-read.controller';
import { SecurityEventService } from './security';
import { SECURITY_EVENT } from '../common/di/security-event.token';

/** Module d'ecriture et de consultation du journal d'audit et de securite. */
@Global()
@Module({
  imports: [CommonModule],
  providers: [
    AuditService,
    AuditReadService,
    SecurityEventService,
    { provide: SECURITY_EVENT, useExisting: SecurityEventService },
  ],
  exports: [AuditService, AuditReadService, SecurityEventService, SECURITY_EVENT],
  controllers: [AuditReadController],
})
export class AuditModule {}
