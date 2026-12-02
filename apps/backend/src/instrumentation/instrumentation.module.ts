// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Module d’instrumentation Prometheus
// Fichier : apps/backend/src/instrumentation/instrumentation.module.ts
// Ticket : TAKT-L11-02
//
// Module transverse exposant `GET /metrics` et collectant les métriques
// métier/solver depuis PostgreSQL.
// Aucun des 11 modules métier n’est importé : seuls `CommonModule` (token
// PRISMA) et les providers d’instrumentation le constituent, ce qui respecte
// la matrice de dépendances et GG-13.
// ============================================================================

import { Module, NestModule, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { CommonModule } from '../modules/common/common.module';
import { MetricsRegistry, metricsRegistry } from './metrics.registry';
import { MetricsService, metricsService } from './metrics.service';
import { MetricsController } from './metrics.controller';
import { HttpMetricsMiddleware } from './http-metrics.middleware';
import { BusinessCollectorService } from './business-collector.service';

@Module({
  imports: [CommonModule],
  controllers: [MetricsController],
  providers: [
    { provide: MetricsRegistry, useValue: metricsRegistry },
    { provide: MetricsService, useValue: metricsService },
    HttpMetricsMiddleware,
    BusinessCollectorService,
  ],
  exports: [MetricsService],
})
export class InstrumentationModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(HttpMetricsMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
