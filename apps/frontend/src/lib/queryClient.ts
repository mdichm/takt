// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { QueryClient } from '@tanstack/react-query';
import { ErreurHttp } from './errors';

/** Nombre maximal de reprises pour les erreurs transitoires. */
export const MAX_REESSAIS_QUERY = 3;

/**
 * Décide si une requête TanStack Query peut être rejouée.
 *
 * Les erreurs HTTP métier sont irréversibles : les rejouer ne peut pas
 * corriger la requête et risquerait de boucler le renouvellement de session.
 * Seuls le limitation de débit, les erreurs serveur et les erreurs réseau
 * benefit d'un retry borné.
 */
export function doitReessayerQuery(nombreEchecs: number, erreur: unknown): boolean {
  if (nombreEchecs >= MAX_REESSAIS_QUERY) {
    return false;
  }

  if (erreur instanceof ErreurHttp) {
    return erreur.statut === 429 || erreur.statut >= 500;
  }

  return erreur instanceof TypeError;
}

/**
 * Client de requête partagé par l'application.
 *
 * - retry : 3 tentatives avec backoff exponentiel (1s, 2s, 4s)
 * - staleTime : 5 min (les données sont considérées fraîches)
 * - gcTime : 10 min avant purge du cache inactif
 *
 * Instancié une fois dans main.tsx et injecté aux stores via
 * userStore.configurerQueryClient / versionStore.configurerQueryClient.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: doitReessayerQuery,
      retryDelay: (index) => Math.min(1000 * 2 ** index, 4000),
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
});
