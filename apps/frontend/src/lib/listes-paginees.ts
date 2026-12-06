// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { z, type ZodTypeAny } from 'zod';
import { zEnvelope, zPaginationMeta, type MetaApi } from '@takt/contracts';
import { validerReponseApi } from './validation';
import { ErreurHttp } from './errors';

/** Métadonnées de pagination communes à tous les écrans de liste. */
export interface PaginationListe {
  page: number;
  pageSize: number;
  total: number;
  requestId?: string;
  timestamp?: string;
}

/** Résultat normalisé d’une liste paginée. */
export interface ListePaginee<T> {
  items: T[];
  meta: PaginationListe;
}

/**
 * Schéma d’enveloppe acceptant les deux contenus de liste observés :
 * un tableau simple ou un objet `{ items, meta }`.
 */
export function zReponseListeFlexible(items: ZodTypeAny) {
  return zEnvelope(
    z.union([
      z.array(items),
      z.object({ items: z.array(items), meta: zPaginationMeta }),
    ]),
  );
}

/** Ajoute la pagination par défaut aux métadonnées générales de l’API. */
function versPaginationListe(meta: MetaApi): PaginationListe {
  return {
    page: meta.page ?? 1,
    pageSize: meta.pageSize ?? 20,
    total: meta.total ?? 0,
  };
}

/**
 * Normalise le contenu dé-enveloppé d’une liste et valide chaque item.
 * La méta imbriquée dans `data` prévaut sur celle de l’enveloppe.
 */
export function normaliserListe<T>(
  reponse: { data: unknown; meta: MetaApi },
  schemaItem: ZodTypeAny,
): ListePaginee<T> {
  const contenu = reponse.data;
  let items: unknown[];
  let meta: PaginationListe;

  if (Array.isArray(contenu)) {
    items = contenu;
    meta = versPaginationListe(reponse.meta);
  } else if (
    contenu !== null &&
    typeof contenu === 'object' &&
    Array.isArray((contenu as { items?: unknown }).items)
  ) {
    const liste = contenu as { items: unknown[]; meta?: PaginationListe };
    items = liste.items;
    meta = liste.meta ?? versPaginationListe(reponse.meta);
  } else {
    throw new ErreurHttp(
      'VALIDATION_ERROR',
      400,
      'Format de liste invalide : attendu un tableau ou un objet paginé.',
    );
  }

  return {
    items: items.map((item) => validerReponseApi(schemaItem, item)) as T[],
    meta,
  };
}
