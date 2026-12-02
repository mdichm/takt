// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// FIXTURE DE TEST - VIOLATION TE-SEC-06 (injection volontaire pour preuve par l'echec)
// Controleur d'export : nom incorrect et appel synchrone : DOIT etre detecte.

import { Controller, Get } from '@nestjs/common';

@Controller('exports')
export class ExportController {
  @Get()
  list() {
    return [];
  }
}