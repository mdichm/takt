// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// FIXTURE DE TEST - VIOLATION TE-SEC-05 (injection volontaire pour preuve par l'echec)
// Mutation directe sur JournalAudit : DOIT etre detecte.

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class AuditWriteService {
  constructor(private prisma: PrismaService) {}

  async purge() {
    // <<< violation : mutation directe sur JournalAudit (update/delete/deleteMany/updateMany)
    await this.prisma.journalAudit.updateMany({
      where: { createdAt: { lt: new Date('2020-01-01') } },
      data: { archived: true },
    });
  }
}