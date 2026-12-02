// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// FIXTURE DE TEST - VIOLATION TE-SEC-04 (injection volontaire pour preuve par l'echec)
// Route mutative SANS DepartmentScopeGuard : DOIT etre detecte.

import { Controller, Post } from '@nestjs/common';

@Controller('groupes')
export class GroupeController {
  @Post()
  create() {
    // <<< violation : @Post sans DepartmentScopeGuard (pas de scopage departement)
  }
}