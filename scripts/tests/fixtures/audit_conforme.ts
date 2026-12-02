// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// FIXTURE DE TEST - CAS CONFORME TE-SEC-05
// Lecture seule de JournalAudit : ne doit pas declencher d'alerte.

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class AuditReadService {
  constructor(private prisma: PrismaService) {}

  async lister() {
    // conforme : lecture seule (findMany), pas de mutation
    return this.prisma.journalAudit.findMany({
      where: { action: 'CREATE' },
      take: 50,
    });
  }
}