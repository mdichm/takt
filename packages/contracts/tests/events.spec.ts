// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { zEvenementApplicatif, type EvenementVersionPubliee } from '../src/events';

describe('contrats d’événements', () => {
  it('accepte les types d’événements canoniques', () => {
    const evenements = [
      {
        type: 'generation.progress',
        versionId: '11111111-1111-4111-8111-111111111111',
        progression: 50,
      },
      { type: 'generation.done', versionId: '11111111-1111-4111-8111-111111111111' },
      {
        type: 'export.ready',
        exportId: '22222222-2222-4222-8222-222222222222',
        format: 'xlsx',
        url: '/exports/1',
      },
      {
        type: 'notification',
        notificationId: '33333333-3333-4333-8333-333333333333',
        titre: 'Information',
        message: 'Traitement terminé',
      },
      {
        type: 'version.published',
        versionId: '44444444-4444-4444-8444-444444444444',
        semestreId: '55555555-5555-4555-8555-555555555555',
        anneeId: '66666666-6666-4666-8666-666666666666',
        datePublication: '2026-06-15T10:00:00.000Z',
      },
    ];

    for (const evenement of evenements) {
      expect(zEvenementApplicatif.parse(evenement)).toEqual(evenement);
    }
  });

  it('version.published : inférence du type TypeScript', () => {
    const e: EvenementVersionPubliee = {
      type: 'version.published',
      versionId: '44444444-4444-4444-8444-444444444444',
      semestreId: '55555555-5555-4555-8555-555555555555',
      anneeId: '66666666-6666-4666-8666-666666666666',
      datePublication: '2026-06-15T10:00:00.000Z',
    };
    expect(e.type).toBe('version.published');
  });

  it('refuse un type inconnu', () => {
    expect(zEvenementApplicatif.safeParse({ type: 'inconnu' }).success).toBe(false);
  });
});
