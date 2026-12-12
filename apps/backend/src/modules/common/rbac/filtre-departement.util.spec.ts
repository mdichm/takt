// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { appliquerFiltreDepartement } from './filtre-departement.util';

describe('appliquerFiltreDepartement', () => {
  it('filtre Departement par id et jamais par departementId', () => {
    const resultat = appliquerFiltreDepartement({}, ['dep-1'], 'id');
    expect(resultat).toEqual({ id: { in: ['dep-1'] } });
    expect(resultat).not.toHaveProperty('departementId');
  });

  it('filtre Utilisateur par departementId', () => {
    expect(appliquerFiltreDepartement({}, ['dep-1'], 'departementId')).toEqual({
      departementId: { in: ['dep-1'] },
    });
  });

  it('ne modifie pas la requête sans département autorisé', () => {
    const where = { estActif: true };
    expect(appliquerFiltreDepartement(where, [], 'id')).toBe(where);
  });
});
