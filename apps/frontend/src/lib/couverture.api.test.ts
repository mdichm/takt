// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { type Couverture } from '@takt/contracts';
import { couvertureApi } from './couverture.api';
import { configurerApi } from './api';

const URL_BASE = 'http://test.api';
const UUID_VERSION = '11111111-1111-4111-8111-111111111111';
const ISO = '2026-01-01T00:00:00Z';

function reponseJson(statut: number, corps: unknown): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'content-type': 'application/json' },
  });
}

/** Construit une enveloppe API { data, error, meta }. */
function enveloppe(
  data: unknown,
  erreur: { code: string; message?: string } | null = null,
): unknown {
  return {
    data,
    error: erreur,
    meta: { requestId: 'req-test', timestamp: ISO },
  };
}

let fabriqueReponse: ((url: string) => Response) | null = null;

const fetchMocke = vi.fn(async (input: RequestInfo | URL) => {
  if (fabriqueReponse) {
    return fabriqueReponse(String(input));
  }
  return reponseJson(500, enveloppe(null, { code: 'INTERNAL_ERROR' }));
});

function configurerClient() {
  configurerApi({
    baseUrl: URL_BASE,
    obtenirJeton: () => 'jeton-access-1',
    surSessionExpirée: () => {},
    journaliser: () => {},
  });
}

beforeEach(() => {
  globalThis.fetch = fetchMocke;
  vi.mocked(fetchMocke).mockClear();
  fabriqueReponse = null;
  configurerClient();
});

/** Extrait le premier appel fetch. */
function appelFetch(): { url: string; init: RequestInit } {
  const [url, init] =
    (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
  return { url, init };
}

function couvertureValide(overrides: Partial<Couverture> = {}): Couverture {
  const base: Couverture = {
    parAffectation: [],
    parDepartement: [],
    tauxGlobal: 100,
    estConforme: true,
    seancesOrphelines: [],
    ...overrides,
  };
  return base;
}

describe('couvertureApi — schémas d’enveloppe (GG-05)', () => {
  describe('lireCouverture (GET /versions/:id/couverture)', () => {
    it('appelle GET avec l’ID de version encodé et retourne data de l’enveloppe', async () => {
      const cov = couvertureValide();
      fabriqueReponse = () => reponseJson(200, enveloppe(cov, null));

      const resultat = await couvertureApi.lireCouverture(UUID_VERSION);

      const { url } = appelFetch();
      expect(url).toBe(`${URL_BASE}/versions/${encodeURIComponent(UUID_VERSION)}/couverture`);
      expect(resultat.tauxGlobal).toBe(100);
      expect(resultat.estConforme).toBe(true);
    });

    it('rejette une réponse qui n’est pas une enveloppe valide (VALIDATION_ERROR)', async () => {
      fabriqueReponse = () =>
        reponseJson(200, {
          data: 'pas_un_objet',
          error: null,
          meta: { requestId: 'req-test', timestamp: ISO },
        });

      await expect(couvertureApi.lireCouverture(UUID_VERSION)).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
        statut: 400,
      });
    });

    it('lance une erreur si data est null', async () => {
      fabriqueReponse = () => reponseJson(200, enveloppe(null, null));

      await expect(couvertureApi.lireCouverture(UUID_VERSION)).rejects.toThrow(
        'Aucune donnée de couverture retournée.',
      );
    });
  });
});