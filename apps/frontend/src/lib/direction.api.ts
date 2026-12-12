// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from 'zod';
import { api } from './api';
import { normaliserListe, zReponseListeFlexible, type ListePaginee } from './listes-paginees';
import { validerReponseApi } from './validation';
import {
  zEnvelope,
  zVersionItem,
  zVersionListeItem,
  zExportItem,
  zStatutValidationRepartition,
  type ActionTransition,
  type EtatVersion,
  type ExportInput,
  type ExportItem,
  type StatutValidationRepartition,
  type VersionItem,
  type VersionListeItem,
} from '@takt/contracts';

const zEnveloppeTransition = zEnvelope(zVersionItem);
const zEnveloppeStatutsValidation = zEnvelope(z.array(zStatutValidationRepartition));

export const directionApi = {
  /*───── Versions ─────*/

  /** Liste paginée des versions (GET /api/v1/versions). */
  async listerVersions(
    filtres?: {
      page?: number;
      pageSize?: number;
      etat?: EtatVersion;
      search?: string;
      sortBy?: 'etat' | 'createdAt' | 'updatedAt';
      sortDirection?: 'asc' | 'desc';
    },
  ): Promise<ListePaginee<VersionListeItem>> {
    const params = new URLSearchParams();
    if (filtres?.page) params.set('page', String(filtres.page));
    if (filtres?.pageSize) params.set('pageSize', String(filtres.pageSize));
    if (filtres?.etat) params.set('etat', filtres.etat);
    if (filtres?.search) params.set('search', filtres.search);
    if (filtres?.sortBy) params.set('sortBy', filtres.sortBy);
    if (filtres?.sortDirection) params.set('sortDirection', filtres.sortDirection);

    const reponse = await api.get<unknown>(`/versions?${params.toString()}`, {
      schema: zReponseListeFlexible(zVersionListeItem),
    });
    return normaliserListe<VersionListeItem>(reponse, zVersionListeItem);
  },

  /** Détail d'une version (GET /api/v1/versions/:id). */
  async obtenirVersion(id: string): Promise<VersionItem> {
    const reponse = await api.get<VersionItem>(
      `/versions/${encodeURIComponent(id)}`,
      { schema: zEnvelope(zVersionItem) },
    );
    if (!reponse.data) {
      throw new Error('Version introuvable.');
    }
    return validerReponseApi(zVersionItem, reponse.data);
  },

  /**
   * Applique une transition de workflow (POST /api/v1/versions/:id/transition).
   * Retourne un VersionItem complet (9 champs exigés par le contrat zVersionItem).
   * Le backend sélectionne désormais tous les champs : aucun fallback n'est nécessaire.
   */
  async transitionnerVersion(
    id: string,
    action: ActionTransition,
    motif?: string,
    typeMotif?: 'pedagogique' | 'planning' | 'autre',
  ): Promise<VersionItem> {
    const reponse = await api.post<unknown>(
      `/versions/${encodeURIComponent(id)}/transition`,
      {
        action,
        ...(motif !== undefined ? { motif } : {}),
        ...(typeMotif !== undefined ? { typeMotif } : {}),
      },
      { schema: zEnveloppeTransition },
    );
    if (!reponse.data) {
      throw new Error('Aucune version retournée par la transition.');
    }
    return validerReponseApi(zVersionItem, reponse.data);
  },

  /** Duplique une version archivée en nouvel état initial (POST /api/v1/versions/:id/dupliquer). */
  async dupliquerVersionArchivee(id: string): Promise<VersionItem> {
    const reponse = await api.post<unknown>(
      `/versions/${encodeURIComponent(id)}/dupliquer`,
      {},
      { schema: zEnvelope(zVersionItem) },
    );
    if (!reponse.data) {
      throw new Error('Aucune version retournée par la duplication.');
    }
    return validerReponseApi(zVersionItem, reponse.data);
  },

  /*───── Validation par département ─────*/

  /** Liste les statuts de validation par département (GET /repartition/revalidation/statuts). */
  async listerStatutsValidation(
    versionId: string,
  ): Promise<
    Array<{
      departementId: string;
      etat: string;
      revision: number;
      motif?: string | null;
    }>
  > {
    const params = new URLSearchParams({ versionId });
    const reponse = await api.get<StatutValidationRepartition[]>(
      `/repartition/revalidation/statuts?${params.toString()}`,
      { schema: zEnveloppeStatutsValidation },
    );
    const statuts = reponse.data ?? [];
    return statuts.map((statut) => ({
      departementId: statut.departementId,
      etat: statut.etat,
      revision: statut.revision,
      motif: statut.motif ?? null,
    }));
  },

  /*───── Exports ─────*/

  /** Demande la génération d'un export (POST /api/v1/exports). */
  async preparerExport(donnees: ExportInput): Promise<{
    exportId: string;
    url: string;
    expiresAt: string;
  }> {
    const reponse = await api.post<ExportItem>('/exports', donnees, {
      schema: zEnvelope(zExportItem),
    });
    if (!reponse.data) {
      throw new Error('Aucun export retourné.');
    }
    const exporte = validerReponseApi(zExportItem, reponse.data);
    return {
      exportId: exporte.id,
      url: exporte.url ?? '',
      expiresAt: exporte.expiresAt ?? '',
    };
  },

  /** Historique paginé des exports (GET /api/v1/exports). */
  async listerExports(
    filtres?: {
      page?: number;
      pageSize?: number;
      format?: 'xlsx' | 'pdf' | 'ics';
    },
  ): Promise<ListePaginee<{
    id: string;
    versionId: string;
    format: string;
    dateGeneration: string;
    url?: string;
    expiresAt?: string;
    tailleOctets?: number;
    statut?: string;
  }>> {
    const params = new URLSearchParams();
    if (filtres?.page) params.set('page', String(filtres.page));
    if (filtres?.pageSize) params.set('pageSize', String(filtres.pageSize));
    if (filtres?.format) params.set('format', filtres.format);

    const reponse = await api.get<unknown>(`/exports?${params.toString()}`, {
      schema: zReponseListeFlexible(zExportItem),
    });
    const liste = normaliserListe<ExportItem>(reponse, zExportItem);
    return {
      items: liste.items.map((i) => ({
        id: i.id,
        versionId: i.versionId,
        format: i.format,
        dateGeneration: i.dateGeneration,
        url: i.url ?? undefined,
        expiresAt: i.expiresAt ?? undefined,
        tailleOctets: i.tailleOctets ?? undefined,
        statut: i.statut ?? undefined,
      })),
      meta: liste.meta,
    };
  },
};

export type {
  VersionItem,
  ExportInput,
  ActionTransition,
  EtatVersion,
};