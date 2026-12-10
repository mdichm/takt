// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { type VersionItem, type VersionListeItem } from '@takt/contracts';
import { directionApi } from './direction.api';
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

/** VersionItem valide avec les 9 champs du contrat. */
function versionItemValide(overrides: Partial<VersionItem> = {}): VersionItem {
  return {
    id: UUID_VERSION,
    semestreId: '22222222-2222-2222-2222-222222222222',
    anneeId: '33333333-3333-3333-3333-333333333333',
    etat: 'brouillon',
    snapshotId: null,
    datePublication: null,
    publiePar: null,
    createdAt: ISO,
    updatedAt: ISO,
    ...overrides,
  };
}

/** Item de liste valide : `zVersionItem` + le libellé calculé par le backend. */
function versionListeItemValide(
  overrides: Partial<VersionListeItem> = {},
): VersionListeItem {
  return {
    ...versionItemValide(),
    libelle: '2026-2027 · S1',
    ...overrides,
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

function appelFetch(): { url: string; init: RequestInit } {
  const [url, init] =
    (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
  return { url, init };
}

describe('directionApi.transitionnerVersion (TAKT-L06-11)', () => {
  it('appelle POST /versions/:id/transition avec l’action et retourne un VersionItem (9 champs)', async () => {
    const attendu = versionItemValide({ etat: 'generation' });
    fabriqueReponse = () => reponseJson(200, enveloppe(attendu, null));

    const resultat = await directionApi.transitionnerVersion(
      UUID_VERSION,
      'lancerGeneration',
    );

    const { url, init } = appelFetch();
    expect(url).toBe(`${URL_BASE}/versions/${UUID_VERSION}/transition`);
    expect(init.method).toBe('POST');
    expect(init.body).toContain('"action":"lancerGeneration"');

    // Les 9 champs du contrat sont présents.
    for (const champ of [
      'id',
      'semestreId',
      'anneeId',
      'etat',
      'snapshotId',
      'datePublication',
      'publiePar',
      'createdAt',
      'updatedAt',
    ]) {
      expect(resultat).toHaveProperty(champ);
    }
    expect(resultat.id).toBe(UUID_VERSION);
    expect(resultat.etat).toBe('generation');
    expect(resultat.anneeId).toBe('33333333-3333-3333-3333-333333333333');
    expect(resultat.createdAt).toBe(ISO);
    expect(resultat.updatedAt).toBe(ISO);
  });

  it('rejette une réponse incomplète (champs obligatoires manquants)', async () => {
    // Réponse sans anneeId, createdAt, updatedAt (défaut TAKT-L06-11 avant correction).
    fabriqueReponse = () =>
      reponseJson(200, enveloppe({ id: UUID_VERSION, etat: 'brouillon' }, null));

    await expect(
      directionApi.transitionnerVersion(UUID_VERSION, 'editer'),
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });

  it('passe la validation zVersionItem sur une réponse complète', async () => {
    const attendu = versionItemValide({ etat: 'publie', publiePar: UUID_VERSION });
    fabriqueReponse = () => reponseJson(200, enveloppe(attendu, null));

    const resultat = await directionApi.transitionnerVersion(
      UUID_VERSION,
      'publier',
      'motif de test',
      'pedagogique',
    );

    const { init } = appelFetch();
    expect(init.body).toContain('"motif":"motif de test"');
    expect(init.body).toContain('"typeMotif":"pedagogique"');
    expect(resultat.etat).toBe('publie');
    expect(resultat.publiePar).toBe(UUID_VERSION);
  });

  it('lance une erreur si data est null', async () => {
    fabriqueReponse = () => reponseJson(200, enveloppe(null, null));

    await expect(
      directionApi.transitionnerVersion(UUID_VERSION, 'editer'),
    ).rejects.toThrow('Aucune version retournée par la transition.');
  });
});

/**
 * Non-régression TAKT-L14-12 : l'API renvoie une enveloppe UNIQUE
 * `{ data, error, meta }`. Le client HTTP la dé-enveloppe et ne restitue que
 * `{ data, meta }` : le client métier ne doit donc plus revalider
 * l'enveloppe (le champ `error` y est absent).
 */
describe('directionApi.listerVersions (enveloppe unique — TAKT-L14-12)', () => {
  it('retourne les items et la pagination depuis une enveloppe unique', async () => {
    const version = versionListeItemValide({ etat: 'publie' });
    fabriqueReponse = () =>
      reponseJson(
        200,
        enveloppe(
          {
            items: [version],
            meta: { page: 1, pageSize: 20, total: 1 },
          },
          null,
        ),
      );

    const resultat = await directionApi.listerVersions();

    expect(resultat.items).toHaveLength(1);
    expect(resultat.items[0]?.id).toBe(UUID_VERSION);
    expect(resultat.items[0]?.libelle).toBe('2026-2027 · S1');
    expect(resultat.meta).toEqual({ page: 1, pageSize: 20, total: 1 });
  });

  it('accepte également un tableau simple dans data', async () => {
    const version = versionListeItemValide({ etat: 'valide' });
    fabriqueReponse = () => reponseJson(200, enveloppe([version], null));

    const resultat = await directionApi.listerVersions();

    expect(resultat.items).toEqual([version]);
    expect(resultat.meta).toEqual({ page: 1, pageSize: 20, total: 0 });
  });

  it('retourne une liste vide quand la réponse ne contient aucune version', async () => {
    fabriqueReponse = () =>
      reponseJson(
        200,
        enveloppe({ items: [], meta: { page: 1, pageSize: 20, total: 0 } }, null),
      );

    const resultat = await directionApi.listerVersions();

    expect(resultat.items).toEqual([]);
    expect(resultat.meta).toEqual({ page: 1, pageSize: 20, total: 0 });
  });
});