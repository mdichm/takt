// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { api } from './api';
import { validerReponseApi } from './validation';
import { zCouverture, type Couverture, zEnvelope } from '@takt/contracts';

const zEnveloppeCouverture = zEnvelope(zCouverture);

/**
 * Client API typé — Couverture pédagogique (TAKT-L06-09).
 * Endpoint : GET /api/v1/versions/:id/couverture
 */
export const couvertureApi = {
  /**
   * Lit la couverture pédagogique d'une version.
   * Retourne le taux global, la conformité, les séances orphelines et le détail par affectation/département.
   */
  async lireCouverture(versionId: string): Promise<Couverture> {
    const reponse = await api.get<unknown>(
      `/versions/${encodeURIComponent(versionId)}/couverture`,
      { schema: zEnveloppeCouverture },
    );
    if (!reponse.data) {
      throw new Error('Aucune donnée de couverture retournée.');
    }
    return validerReponseApi(zCouverture, reponse.data);
  },
};