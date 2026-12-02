// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Middleware de métriques HTTP Prometheus
// Fichier : apps/backend/src/instrumentation/http-metrics.middleware.ts
// Ticket : TAKT-L11-02
//
// Enveloppe chaque requête HTTP pour alimenter :
//   - `http_request_duration_seconds` (histogramme, buckets SPEC §3)
//   - `http_requests_total` (compteur)
//
// Labels : `method`, `route` (normalisée pour limiter la cardinalité), `status`.
// ============================================================================

import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { MetricsService } from './metrics.service';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const NOMBRES = /\b\d+\b/g;

/** Normalise l’URL d’une requête pour limiter la cardinalité du label `route`. */
function normaliserRoute(url: string): string {
  return url
    .replace(UUID, ':id')
    .replace(NOMBRES, ':id')
    .replace(/\/$/, '') || '/';
}

@Injectable()
export class HttpMetricsMiddleware implements NestMiddleware {
  private readonly logger = new Logger(HttpMetricsMiddleware.name);

  constructor(private readonly metricsService: MetricsService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const debut = process.hrtime.bigint();
    res.on('finish', () => {
      try {
        const dureeNanos = process.hrtime.bigint() - debut;
        const secondes = Number(dureeNanos) / 1_000_000_000;
        const route = normaliserRoute(req.url ?? '');
        const statut = res.statusCode ?? 0;
        const methode = req.method ?? 'UNKNOWN';
        this.metricsService.observeRequestDuration(
          methode,
          route,
          statut,
          secondes,
        );
        this.metricsService.incRequestsTotal(methode, route, statut);
      } catch (err) {
        // Jamais bloquant : une erreur de collecte ne doit pas casser la réponse.
        this.logger.warn(
          `Échec de collecte des métriques HTTP : ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    });
    next();
  }
}
