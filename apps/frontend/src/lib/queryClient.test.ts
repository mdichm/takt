// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { ErreurHttp } from './errors';
import { doitReessayerQuery } from './queryClient';

function erreur(statut: number): ErreurHttp {
  const code =
    statut === 400
      ? 'VALIDATION_ERROR'
      : statut === 401
        ? 'UNAUTHORIZED'
        : statut === 403
          ? 'FORBIDDEN'
          : statut === 404
            ? 'NOT_FOUND'
            : statut === 409
              ? 'WORKFLOW_INVALID_TRANSITION'
              : statut === 429
                ? 'RATE_LIMITED'
                : 'INTERNAL_ERROR';
  return new ErreurHttp(code, statut, 'Erreur test');
}

describe('politique de retry TanStack Query', () => {
  it.each([400, 401, 403, 404, 409])('ne rejoue jamais une erreur HTTP %i', (statut) => {
    expect(doitReessayerQuery(0, erreur(statut))).toBe(false);
    expect(doitReessayerQuery(3, erreur(statut))).toBe(false);
  });

  it('rejoue au maximum trois fois une erreur 429 ou 5xx', () => {
    expect(doitReessayerQuery(0, erreur(429))).toBe(true);
    expect(doitReessayerQuery(2, erreur(500))).toBe(true);
    expect(doitReessayerQuery(3, erreur(500))).toBe(false);
  });

  it('borne aussi les erreurs réseau à trois tentatives', () => {
    expect(doitReessayerQuery(2, new TypeError('Échec réseau'))).toBe(true);
    expect(doitReessayerQuery(3, new TypeError('Échec réseau'))).toBe(false);
  });
});
