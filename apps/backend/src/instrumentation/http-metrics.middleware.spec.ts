// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Tests unitaires du middleware de métriques HTTP
// Fichier : apps/backend/src/instrumentation/http-metrics.middleware.spec.ts
// Ticket : TAKT-L11-02
// ============================================================================

import { describe, expect, it } from 'vitest';
import { Request, Response } from 'express';
import { HttpMetricsMiddleware } from './http-metrics.middleware';
import { MetricsService } from './metrics.service';
import { MetricsRegistry } from './metrics.registry';

/** Crée un registre, son service et son middleware, isolés pour le test. */
function nouvelleInstance() {
  const registre = new MetricsRegistry();
  const service = new MetricsService(registre);
  const middleware = new HttpMetricsMiddleware(service);
  return { registre, service, middleware };
}

/** Simule une réponse HTTP dont l’événement `finish` est différé. */
function reponseSimulee(statut: number): Response {
  const res = {
    statusCode: statut,
    on: (event: string, cb: () => void) => {
      if (event === 'finish') {
        setTimeout(cb, 0);
      }
      return res;
    },
  } as unknown as Response;
  return res;
}

describe('HttpMetricsMiddleware', () => {
  it('enregistre la durée et le compteur pour chaque réponse', async () => {
    const { registre, middleware } = nouvelleInstance();

    const req = {
      method: 'GET',
      url: '/api/v1/versions/550e8400-e29b-41d4-a716-446655440000',
    } as unknown as Request;
    middleware.use(req, reponseSimulee(200), () => undefined);

    // Attend l’événement 'finish' simulé.
    await new Promise((resolve) => setTimeout(resolve, 50));

    const texte = await registre.metrics();
    const lignes = texte.split('\n');
    const ligneCompteur = lignes.find((l) => l.startsWith('http_requests_total{'));
    const ligneDuree = lignes.find((l) => l.startsWith('http_request_duration_seconds'));
    expect(ligneCompteur).toContain('method="GET"');
    expect(ligneCompteur).toContain('route="/api/v1/versions/:id"');
    expect(ligneCompteur).toContain('status="200"');
    expect(ligneCompteur).toContain('app="takt-backend"');
    expect(ligneDuree).toContain('method="GET"');
    expect(ligneDuree).toContain('route="/api/v1/versions/:id"');
    expect(ligneDuree).toContain('status="200"');
    expect(ligneDuree).toContain('app="takt-backend"');
  });

  it('normalise l’URL pour limiter la cardinalité', async () => {
    const { registre, middleware } = nouvelleInstance();

    const req = { method: 'POST', url: '/api/v1/seances/123' } as unknown as Request;
    middleware.use(req, reponseSimulee(201), () => undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));

    const texte = await registre.metrics();
    const lignes = texte.split('\n');
    const ligne = lignes.find((l) => l.startsWith('http_requests_total{'));
    expect(ligne).toContain('route="/api/v1/seances/:id"');
    expect(texte).not.toContain('/api/v1/seances/123');
  });
});
