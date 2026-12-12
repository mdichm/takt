// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { api } from './api';
import { normaliserListe, type ListePaginee } from './listes-paginees';
import {
  zContrainte,
  type Contrainte,
  type ContrainteCreate,
  type ContrainteUpdate,
  type ContrainteParams,
  zConflitContrainte,
  type ConflitContrainte,
  zEnvelope,
} from '@takt/contracts';

const zEnveloppeContraintes = zEnvelope(zContrainte);
const zEnveloppeConflits = zEnvelope(zConflitContrainte);

/*──────────────────────────────────────────────────────────────────────────────
  API Contraintes (EC-GES-03)
──────────────────────────────────────────────────────────────────────────────*/

export const contraintesApi = {
  /** Liste paginée des contraintes d’une version (GET /contraintes). */
  async lister(
    filtres: {
      versionId?: string;
      type?: string;
      cibleId?: string;
      estActif?: boolean;
      page?: number;
      pageSize?: number;
    },
  ): Promise<ListePaginee<Contrainte>> {
    const params = new URLSearchParams();
    if (filtres.versionId) params.set('versionId', filtres.versionId);
    if (filtres.type) params.set('type', filtres.type);
    if (filtres.cibleId) params.set('cibleId', filtres.cibleId);
    if (filtres.estActif !== undefined)
      params.set('estActif', String(filtres.estActif));
    if (filtres.page) params.set('page', String(filtres.page));
    if (filtres.pageSize) params.set('pageSize', String(filtres.pageSize));

    const reponse = await api.get<unknown>(
      `/contraintes?${params.toString()}`,
      { schema: zEnveloppeContraintes },
    );
    return normaliserListe(reponse, zContrainte);
  },

  /** Détecte les conflits de contraintes d’une version (GET /contraintes/conflits). */
  async detecterConflits(versionId: string): Promise<ConflitContrainte[]> {
    const params = new URLSearchParams({ versionId });
    const reponse = await api.get<unknown>(
      `/contraintes/conflits?${params.toString()}`,
      { schema: zEnveloppeConflits },
    );
    if (!reponse.data) return [];
    return reponse.data as ConflitContrainte[];
  },

  /** Crée une contrainte (POST /contraintes). */
  async creer(
    donnees: ContrainteCreate,
  ): Promise<{ contrainte: Contrainte; avertissements: string[] }> {
    const reponse = await api.post<{
      contrainte: Contrainte;
      avertissements: string[];
    }>('/contraintes', donnees, {
      schema: zContrainte,
    });
    if (!reponse.data) {
      throw new Error('Aucune contrainte retournée à la création.');
    }
    return reponse.data as {
      contrainte: Contrainte;
      avertissements: string[];
    };
  },

  /** Met à jour partiellement une contrainte (PATCH /contraintes/:id). */
  async mettreAJour(
    params: ContrainteParams,
    donnees: ContrainteUpdate,
  ): Promise<Contrainte> {
    const reponse = await api.patch<Contrainte>(
      `/contraintes/${params.id}`,
      donnees,
      { schema: zContrainte },
    );
    if (!reponse.data) {
      throw new Error('Aucune contrainte retournée à la mise à jour.');
    }
    return reponse.data as Contrainte;
  },

  /** Supprime une contrainte (DELETE /contraintes/:id). */
  async supprimer(params: ContrainteParams): Promise<void> {
    await api.del<void>(`/contraintes/${params.id}`);
  },
};

export type { Contrainte, ContrainteCreate, ContrainteUpdate, ContrainteParams };
