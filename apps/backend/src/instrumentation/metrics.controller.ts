// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Contrôleur des métriques Prometheus
// Fichier : apps/backend/src/instrumentation/metrics.controller.ts
// Ticket : TAKT-L11-02
//
// Expose `GET /metrics` au format texte Prometheus (content-type
// `text/plain; version=0.0.4; charset=utf-8`).
//
// Hors du préfixe global `api/v1` et décorée `@RawResponse()` : le corps est
// brut, non enveloppé (conforme à `/health`, TAKT-L01-03).
// ============================================================================

import { Controller, Get, Inject, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { MetricsService } from './metrics.service';
import { RawResponse } from '../modules/common/http/raw-response.decorator';

/** Content-type du format d’exposition Prometheus (SPEC_MONITORING §3). */
const CONTENT_TYPE_PROMETHEUS = 'text/plain; version=0.0.4; charset=utf-8';

@ApiTags('monitoring')
@Controller('metrics')
export class MetricsController {
  constructor(@Inject(MetricsService) private readonly metricsService: MetricsService) {}

  @Get()
  @RawResponse()
  @ApiOperation({ summary: 'Métriques Prometheus de l’application' })
  @ApiResponse({
    status: 200,
    description: 'Métriques au format texte Prometheus',
    content: { 'text/plain': { schema: { type: 'string' } } },
  })
  async getMetrics(@Res() res: Response): Promise<void> {
    res.set('Content-Type', CONTENT_TYPE_PROMETHEUS);
    res.send(await this.metricsService.getRegistry().metrics());
  }
}
