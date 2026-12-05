// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Non-régression : enveloppe unique { data, error, meta }
// Ticket : TAKT-L14-12 (GG-06, ST_TAKT §3.3)
//
// Le défaut corrigé : certains contrôleurs construisaient eux-mêmes l'enveloppe
// `{ data, error, meta }`, alors que l'intercepteur global l'applique déjà. La
// réponse HTTP devenait `{ data: { data, error, meta }, error, meta }`, ce qui
// rendait `data` inaccessible côté client (frontend lisant `data` / `data.items`).
//
// Ces tests composent chaque contrôleur avec l'intercepteur global et vérifient
// que la forme finale est une enveloppe UNIQUE (jamais de `data.data`).
// ============================================================================

import { describe, it, expect, vi } from 'vitest';
import { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { ResponseEnvelopeInterceptor } from '../common/http/response-envelope.interceptor';
import { EnveloppeApi } from '../common/http/api-envelope';
import { GenerationsController } from './generations.controller';
import { GenerationsService } from './generations.service';
import { SelectionController } from './selection/selection.controller';
import { SelectionService } from './selection/selection.service';
import { PreconditionsController } from './preconditions/preconditions.controller';
import { PreconditionsService } from './preconditions/preconditions.service';

/** Compose la sortie d'un handler avec l'intercepteur global d'enveloppe. */
async function envelopper(
  handler: object,
  valeur: unknown,
): Promise<EnveloppeApi> {
  const contexte = {
    switchToHttp: () => ({
      getRequest: () => ({ headers: {}, requestId: 'req-enveloppe' }),
      getResponse: () => ({}),
    }),
    getHandler: () => handler,
  } as unknown as ExecutionContext;
  const next: CallHandler = { handle: () => of(valeur) };
  return (await firstValueFrom(
    new ResponseEnvelopeInterceptor().intercept(contexte, next),
  )) as EnveloppeApi;
}

/** Enveloppe unique : data = donnée métier, error null, meta.requestId présent. */
function verifierEnveloppeUnique(reponse: EnveloppeApi): void {
  expect(reponse.error).toBeNull();
  expect(reponse.meta.requestId).toBe('req-enveloppe');
  // Signature de l'ancien défaut : data contient une seconde enveloppe.
  expect(reponse.data).not.toBeNull();
  expect(
    typeof reponse.data === 'object' && reponse.data !== null && 'data' in reponse.data,
  ).toBe(false);
  expect(
    typeof reponse.data === 'object' && reponse.data !== null && 'error' in reponse.data,
  ).toBe(false);
}


describe('Enveloppe unique — contrôleurs generation (TAKT-L14-12)', () => {
  it('GET /generations : data.items accessible, pas de data.data', async () => {
    const generationsService = {
      listerGenerations: vi.fn().mockResolvedValue({
        items: [{ id: 'gen-1', statut: 'TERMINE' }],
        meta: { page: 1, pageSize: 20, total: 1 },
      }),
    };
    const controller = new GenerationsController(
      generationsService as unknown as GenerationsService,
    );
    const brut = await controller.lister({});
    const reponse = await envelopper(controller.lister.bind(controller), brut);

    verifierEnveloppeUnique(reponse);
    expect((reponse.data as { items: unknown[] }).items).toHaveLength(1);
  });

  it('POST /generations : data.id accessible, pas de data.data', async () => {
    const generationsService = {
      creerGeneration: vi.fn().mockResolvedValue({ id: 'gen-1', statut: 'EN_COURS' }),
    };
    const controller = new GenerationsController(
      generationsService as unknown as GenerationsService,
    );
    const brut = await controller.creer(
      { versionId: 'v-1' },
      { user: { sub: 'u-1' } } as never,
    );
    const reponse = await envelopper(controller.creer.bind(controller), brut);

    verifierEnveloppeUnique(reponse);
    expect((reponse.data as { id: string }).id).toBe('gen-1');
  });

  it('POST /generations/:id/annuler : data.statut accessible', async () => {
    const generationsService = {
      annulerGeneration: vi.fn().mockResolvedValue({ id: 'gen-1', statut: 'ANNULE' }),
    };
    const controller = new GenerationsController(
      generationsService as unknown as GenerationsService,
    );
    const brut = await controller.annuler('gen-1', { user: { sub: 'u-1' } } as never);
    const reponse = await envelopper(controller.annuler.bind(controller), brut);

    verifierEnveloppeUnique(reponse);
    expect((reponse.data as { statut: string }).statut).toBe('ANNULE');
  });

  it('GET /generations/:id/scenarios : data.items et data.statut accessibles', async () => {
    const generationsService = {
      obtenirGeneration: vi.fn().mockResolvedValue({ id: 'gen-1', statut: 'TERMINE' }),
      listerScenarios: vi.fn().mockResolvedValue([{ id: 'sc-1' }]),
    };
    const controller = new GenerationsController(
      generationsService as unknown as GenerationsService,
    );
    const brut = await controller.scenarios('gen-1');
    const reponse = await envelopper(controller.scenarios.bind(controller), brut);

    verifierEnveloppeUnique(reponse);
    const data = reponse.data as { items: unknown[]; statut: string };
    expect(data.items).toHaveLength(1);
    expect(data.statut).toBe('TERMINE');
  });

  it('POST /generations/:id/select : enveloppe unique', async () => {
    const selectionService = {
      selectionnerScenario: vi.fn().mockResolvedValue({ versionId: 'v-1', statut: 'edition' }),
    };
    const controller = new SelectionController(
      selectionService as unknown as SelectionService,
    );
    const brut = await controller.selectionnerScenario(
      'gen-1',
      { scenarioId: 'sc-1' },
      { user: { sub: 'u-1' } } as never,
    );
    const reponse = await envelopper(
      controller.selectionnerScenario.bind(controller),
      brut,
    );

    verifierEnveloppeUnique(reponse);
    expect((reponse.data as { statut: string }).statut).toBe('edition');
  });

  it('GET /generations/preconditions : enveloppe unique', async () => {
    const preconditionsService = {
      checkGenerationPreconditions: vi
        .fn()
        .mockResolvedValue({ autorise: true, blocages: [] }),
    };
    const controller = new PreconditionsController(
      preconditionsService as unknown as PreconditionsService,
    );
    const brut = await controller.preconditions({ versionId: '0f8f8b0a-1111-4222-8333-444444444444' });
    const reponse = await envelopper(controller.preconditions.bind(controller), brut);

    verifierEnveloppeUnique(reponse);
    expect((reponse.data as { autorise: boolean }).autorise).toBe(true);
  });
});
