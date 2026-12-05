// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { api, type ReponseApi, versPagination } from './api';
import { validerReponseApi } from './validation';
import {
  zEnvelope,
  zVersionItem,
  zVersionListe,
  zApercuDuplication,
  zExportItem,
  zExportListe,
  type ActionTransition,
  type ApercuDuplication,
  type DuplicationVersion,
  type EtatVersion,
  type ExportInput,
  type ExportItem,
  type ExportListe,
  type VersionItem,
  type VersionListe,
} from '@takt/contracts';

/**
 * Client API pour les écrans EC-GES-09 (Publication), EC-GES-10 (Archivage)
 * et EC-GES-11 (Exports).
 *
 * Les endpoints utilisés existent déjà côté backend (liste/détail des versions,
 * transition d'état, duplication d'une archive, liste des exports).
 *
 * Les schémas de réponse proviennent tous de @takt/contracts : l'enveloppe
 * unique `{ data, error, meta }` est décrite par `zEnvelope` et les charges
 * utiles par `zVersionItem`, `zVersionListe`, `zExportItem` et `zExportListe`.
 *
 * Le client HTTP dé-enveloppe déjà la réponse et ne restitue que
 * `{ data, meta }` : les normalisateurs portent donc sur le CONTENU de
 * `data`. Revalider `{ data, meta }` contre un schéma d'enveloppe échouait
 * car le champ `error` n'y figure plus (TAKT-L14-12).
 */

interface ListePaginee<T> {
  items: T[];
  meta: { page: number; pageSize: number; total: number };
}

/**
 * Normalise la liste des versions à partir du contenu `data` de l'enveloppe.
 *
 * La validation de l'enveloppe est déjà réalisée par `api.get` (schéma
 * `zEnvelope`) : il ne faut pas revalider l'enveloppe réduite.
 */
function normaliserVersionListe(
  reponse: ReponseApi<VersionListe>,
): ListePaginee<VersionItem> {
  const liste = reponse.data;
  const items = (liste?.items ?? []).map((item: unknown) =>
    validerReponseApi(zVersionItem, item),
  );
  return {
    items,
    meta: versPagination({
      requestId: reponse.meta.requestId,
      timestamp: reponse.meta.timestamp,
      page: liste?.meta.page,
      pageSize: liste?.meta.pageSize,
      total: liste?.meta.total,
    }),
  };
}

export const publicationApi = {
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
  ): Promise<ListePaginee<VersionItem>> {
    const params = new URLSearchParams();
    if (filtres?.page) params.set('page', String(filtres.page));
    if (filtres?.pageSize) params.set('pageSize', String(filtres.pageSize));
    if (filtres?.etat) params.set('etat', filtres.etat);
    if (filtres?.search) params.set('search', filtres.search);
    if (filtres?.sortBy) params.set('sortBy', filtres.sortBy);
    if (filtres?.sortDirection) params.set('sortDirection', filtres.sortDirection);

    const reponse = await api.get<VersionListe>(`/versions?${params.toString()}`, {
      schema: zEnvelope(zVersionListe),
    });
    return normaliserVersionListe(reponse);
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

  /** Applique une transition de workflow (POST /api/v1/versions/:id/transition). */
  async transitionnerVersion(
    id: string,
    action: ActionTransition,
    motif?: string,
    typeMotif?: 'pedagogique' | 'planning' | 'autre',
  ): Promise<VersionItem> {
    const reponse = await api.post<VersionItem>(
      `/versions/${encodeURIComponent(id)}/transition`,
      {
        action,
        ...(motif !== undefined ? { motif } : {}),
        ...(typeMotif !== undefined ? { typeMotif } : {}),
      },
      {
        schema: zEnvelope(zVersionItem),
      },
    );
    if (!reponse.data) {
      throw new Error('Aucune version retournée par la transition.');
    }
    return validerReponseApi(zVersionItem, reponse.data);
  },

  /** Duplique une version archivée en nouvel état initial (POST /api/v1/versions/:id/dupliquer). */
  async dupliquerVersionArchivee(id: string): Promise<VersionItem> {
    const reponse = await api.post<VersionItem>(
      `/versions/${encodeURIComponent(id)}/dupliquer`,
      {},
      { schema: zEnvelope(zVersionItem) },
    );
    if (!reponse.data) {
      throw new Error('Aucune version retournée par la duplication.');
    }
    return validerReponseApi(zVersionItem, reponse.data);
  },

  /** Duplique une version archivée vers une nouvelle année/semestre (POST avec corps). */
  async dupliquerVersionArchiveeAvecCible(
    id: string,
    cible: DuplicationVersion,
  ): Promise<VersionItem> {
    const reponse = await api.post<VersionItem>(
      `/versions/${encodeURIComponent(id)}/dupliquer`,
      cible,
      { schema: zEnvelope(zVersionItem) },
    );
    if (!reponse.data) {
      throw new Error('Aucune version retournée par la duplication.');
    }
    return validerReponseApi(zVersionItem, reponse.data);
  },

  /** Aperçu du volume à dupliquer (GET /api/v1/versions/:id/dupliquer/apercu). */
  async apercuDuplication(id: string): Promise<ApercuDuplication> {
    const reponse = await api.get<ApercuDuplication>(
      `/versions/${encodeURIComponent(id)}/dupliquer/apercu`,
      { schema: zEnvelope(zApercuDuplication) },
    );
    if (!reponse.data) {
      throw new Error('Aucun aperçu retourné.');
    }
    return validerReponseApi(zApercuDuplication, reponse.data);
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
  ): Promise<
    ListePaginee<{
      id: string;
      versionId: string;
      format: string;
      dateGeneration: string;
      url?: string;
      expiresAt?: string;
      tailleOctets?: number;
      statut?: string;
    }>
  > {
    const params = new URLSearchParams();
    if (filtres?.page) params.set('page', String(filtres.page));
    if (filtres?.pageSize) params.set('pageSize', String(filtres.pageSize));
    if (filtres?.format) params.set('format', filtres.format);

    const reponse = await api.get<ExportListe>(`/exports?${params.toString()}`, {
      schema: zEnvelope(zExportListe),
    });
    const liste = reponse.data;
    const items = (liste?.items ?? []).map((item: unknown) =>
      validerReponseApi(zExportItem, item),
    );
    return {
      items: items.map((i) => ({
        id: i.id,
        versionId: i.versionId,
        format: i.format,
        dateGeneration: i.dateGeneration,
        url: i.url ?? undefined,
        expiresAt: i.expiresAt ?? undefined,
        tailleOctets: i.tailleOctets ?? undefined,
        statut: i.statut ?? undefined,
      })),
      meta: versPagination({
        requestId: reponse.meta.requestId,
        timestamp: reponse.meta.timestamp,
        page: liste?.meta.page,
        pageSize: liste?.meta.pageSize,
        total: liste?.meta.total,
      }),
    };
  },
};

export type { VersionItem, ExportInput, ActionTransition, EtatVersion, DuplicationVersion, ApercuDuplication };
