// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// FIXTURE DE TEST - CAS CONFORME TE-SEC-06
// Module d'export avec ExportsController et methode asynchrone : ne doit pas declencher d'alerte.

import { Controller, Post, UseGuards } from '@nestjs/common';
import { RolesGuard } from '../../../common/guards/roles.guard';

@Controller('exports')
@UseGuards(RolesGuard)
export class ExportsController {
  @Post()
  async generer() {
    // conforme : ExportsController (nom reel), methode asynchrone (202 Accepted)
    return { jobId: 'abc' };
  }
}