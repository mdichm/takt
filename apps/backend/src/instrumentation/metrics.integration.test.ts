// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Test d’intégration de l’endpoint /metrics
// Fichier : apps/backend/src/instrumentation/metrics.integration.test.ts
// Ticket : TAKT-L11-02
// ============================================================================

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Response } from 'express';
import request from 'supertest';
import { PRISMA } from '../modules/common/di/prisma.token';
import { MetricsRegistry, metricsRegistry } from './metrics.registry';
import { MetricsService, metricsService } from './metrics.service';
import { MetricsController } from './metrics.controller';

describe('GET /metrics (intégration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MetricsController],
      providers: [
        { provide: MetricsRegistry, useValue: metricsRegistry },
        { provide: MetricsService, useValue: metricsService },
        { provide: PRISMA, useValue: {} },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('retourne 200 au format texte Prometheus, sans enveloppe API', async () => {
    const reponse = await request(app.getHttpServer()).get('/metrics');

    expect(reponse.status).toBe(200);
    expect(reponse.headers['content-type'] ?? '').toContain('text/plain');
    expect(reponse.headers['content-type'] ?? '').toContain('version=0.0.4');

    const corps = reponse.text;
    expect(corps).toContain('# HELP http_requests_total');
    expect(corps).toContain('# HELP takt_generations_started_total');
    expect(corps).toContain('# HELP takt_solver_queue_depth');
    expect(corps).toContain('# TYPE http_requests_total counter');

    // Hors préfixe api/v1 et hors enveloppe { data, error, meta } (GG-06).
    expect(corps).not.toContain('"data"');
    expect(corps).not.toContain('"error"');
    expect(corps).not.toContain('"meta"');
  });

  it('le contrôleur retourne directement le texte du registre', async () => {
    const controleur = app.get(MetricsController);
    let corpsEnvoye = '';
    const res = {
      set: () => undefined,
      send: (body: string) => {
        corpsEnvoye = body;
      },
    } as unknown as Response;
    await controleur.getMetrics(res);
    expect(typeof corpsEnvoye).toBe('string');
    expect(corpsEnvoye).toContain('http_request_duration_seconds');
  });
});
