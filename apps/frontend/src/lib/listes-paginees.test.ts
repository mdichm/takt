// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ErreurHttp } from './errors';
import { normaliserListe, zReponseListeFlexible } from './listes-paginees';

const metaExterne = {
  requestId: 'req-1',
  timestamp: '2026-12-06T00:00:00.000Z',
  page: 1,
  pageSize: 20,
  total: 0,
};

describe('normalisation des listes paginées', () => {
  it('normalise un tableau simple avec la méta externe', () => {
    const resultat = normaliserListe({ data: ['a', 'b'], meta: metaExterne }, z.string());
    expect(resultat.items).toEqual(['a', 'b']);
    expect(resultat.meta).toEqual({ page: 1, pageSize: 20, total: 0 });
  });

  it('normalise une liste déjà paginée', () => {
    const metaInterne = { page: 2, pageSize: 10, total: 3 };
    const resultat = normaliserListe(
      { data: { items: ['a'], meta: metaInterne }, meta: metaExterne },
      z.string(),
    );
    expect(resultat.items).toEqual(['a']);
    expect(resultat.meta).toMatchObject(metaInterne);
  });

  it('donne la priorité à la méta interne quand les deux existent', () => {
    const resultat = normaliserListe(
      {
        data: { items: [], meta: { page: 4, pageSize: 5, total: 0 } },
        meta: { ...metaExterne, page: 1 },
      },
      z.string(),
    );
    expect(resultat.meta).toMatchObject({ page: 4, pageSize: 5, total: 0 });
  });

  it('produit une erreur API contrôlée pour un item invalide', () => {
    expect(() =>
      normaliserListe({ data: [{ id: 'invalide' }], meta: metaExterne }, z.object({ id: z.string().uuid() })),
    ).toThrow(ErreurHttp);
  });
});

describe('zReponseListeFlexible', () => {
  it('accepte les deux formes de contenu', () => {
    const schema = zReponseListeFlexible(z.string());
    expect(schema.safeParse({ data: ['a'], error: null, meta: metaExterne }).success).toBe(true);
    expect(
      schema.safeParse({
        data: { items: ['a'], meta: { page: 1, pageSize: 20, total: 1 } },
        error: null,
        meta: metaExterne,
      }).success,
    ).toBe(true);
  });
});
