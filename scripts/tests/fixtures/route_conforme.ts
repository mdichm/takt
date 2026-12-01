// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// FIXTURE DE TEST - CAS CONFORME TE-SEC-04
// Route mutative AVEC DepartmentScopeGuard : ne doit pas declencher d'alerte.

import { Controller, Post, UseGuards } from '@nestjs/common';
import { DepartmentScopeGuard } from '../../../common/guards/department-scope.guard';

@Controller('groupes')
@UseGuards(DepartmentScopeGuard)
export class GroupeController {
  @Post()
  create() {
    // conforme : DepartmentScopeGuard presente
  }
}