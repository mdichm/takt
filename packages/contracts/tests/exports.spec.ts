// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { zExport, zExportItem, zExportListe, zExportParams, zExportTokenQuery, zStatutExport } from '../src/exports';

const UUID = '11111111-1111-4111-8111-111111111111';

describe('contrat d’export', () => {
  it.each(['xlsx', 'pdf', 'ics'])('accepte le format %s', (format) => {
    expect(zExport.parse({ versionId: UUID, format })).toEqual({ versionId: UUID, format });
  });

  it('refuse un format inconnu', () => {
    expect(zExport.safeParse({ versionId: UUID, format: 'csv' }).success).toBe(false);
  });
});


describe('contrat d’export (etendus)', () => {
  const UUID = '11111111-1111-4111-8111-111111111111';

  it('valide un item d’export complet', () => {
    const item = zExportItem.parse({
      id: UUID,
      versionId: UUID,
      format: 'xlsx',
      cheminFichier: 'exports/v1/e1.xlsx',
      dateGeneration: '2026-11-29T10:00:00Z',
      statut: 'pret',
      tailleOctets: 12345,
      url: 'https://api.takt.local/exports/e1/telechargement?token=abc',
      expiresAt: '2026-11-30T10:00:00Z',
    });
    expect(item.format).toBe('xlsx');
    expect(item.statut).toBe('pret');
  });

  it('accepte un item d’export sans champs optionnels', () => {
    const item = zExportItem.parse({
      id: UUID,
      versionId: UUID,
      format: 'ics',
      cheminFichier: '',
      dateGeneration: '2026-11-29T10:00:00Z',
    });
    expect(item.statut).toBeUndefined();
  });

  it('refuse un statut invalide', () => {
    expect(
      zStatutExport.safeParse('inconnu').success
    ).toBe(false);
    expect(zStatutExport.parse('en_cours')).toBe('en_cours');
    expect(zStatutExport.parse('pret')).toBe('pret');
    expect(zStatutExport.parse('expire')).toBe('expire');
  });

  it('valide les params d’export', () => {
    expect(zExportParams.parse({ id: UUID })).toEqual({ id: UUID });
  });

  it('valide le query token de telechargement', () => {
    expect(zExportTokenQuery.parse({ token: 'abc123' })).toEqual({ token: 'abc123' });
    expect(zExportTokenQuery.safeParse({ token: '' }).success).toBe(false);
  });

  it('valide une liste d’exports paginee', () => {
    const liste = zExportListe.parse({
      items: [
        {
          id: UUID,
          versionId: UUID,
          format: 'xlsx',
          cheminFichier: 'exports/v1/e1.xlsx',
          dateGeneration: '2026-11-29T10:00:00Z',
        },
      ],
      meta: { page: 1, pageSize: 20, total: 1 },
    });
    expect(liste.items).toHaveLength(1);
    expect(liste.meta.total).toBe(1);
  });
});
