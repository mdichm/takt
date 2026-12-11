// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { zVersionListeItem, type VersionItem, type VersionListeItem } from '@takt/contracts';
import { api } from '@/lib/api';
import { normaliserListe, zReponseListeFlexible } from '@/lib/listes-paginees';
import { versionsApi } from '@/lib/versions.api';
import { userStore } from '@/stores/userStore';
import { versionStore } from '@/stores/versionStore';

/** Clé de cache de la liste des versions candidates. */
export const cleVersionsRdep = ['versions', 'rdep', 'contexte'] as const;

/** Contexte RDEP complet, dérivé d'une version et du périmètre de session. */
export interface ContexteRdep {
  version: VersionItem;
  departementId: string;
}

/**
 * Initialise de façon centralisée le contexte RDEP.
 *
 * Aucun contexte partiel n'est publié : version, semestre, département et
 * état workflow doivent tous être connus.
 */
export function useContexteRepartition(): {
  contexte: ContexteRdep | null;
  estChargement: boolean;
  erreur: Error | null;
  recharger: () => void;
} {
  const session = userStore((state) => state.session);
  const etatSession = userStore((state) => state.etatSession);
  const departementId = session?.departementIds[0] ?? null;
  const estAutorise = etatSession === 'authentifie' && session?.role === 'rdep' && !!departementId;

  const listeQuery = useQuery({
    queryKey: cleVersionsRdep,
    queryFn: async () => {
      const reponse = await api.get<unknown>('/versions?page=1&pageSize=50', {
        schema: zReponseListeFlexible(zVersionListeItem),
      });
      return normaliserListe<VersionListeItem>(reponse, zVersionListeItem);
    },
    enabled: estAutorise,
    staleTime: 60 * 1000,
  });

  const versionSelectionnee = useMemo(() => {
    const versions = listeQuery.data?.items ?? [];
    return versions.find((version) => version.etat === 'initial') ?? versions[0] ?? null;
  }, [listeQuery.data]);

  const versionQuery = useQuery({
    queryKey: ['versions', 'rdep', 'detail', versionSelectionnee?.id],
    queryFn: async () => {
      // `versionsApi.obtenirVersion` expose `anneeId`, qui complète la clé de
      // résolution du plan d'études (département + année + semestre).
      return versionsApi.obtenirVersion(versionSelectionnee!.id);
    },
    enabled: estAutorise && !!versionSelectionnee,
  });

  const version = versionQuery.data ?? null;
  const contexte = useMemo<ContexteRdep | null>(() => {
    if (!version || !departementId || !version.semestreId || !version.anneeId || !version.etat) {
      return null;
    }
    return { version, departementId };
  }, [version, departementId]);

  useEffect(() => {
    if (!estAutorise) {
      versionStore.getState().effacerContexteRepartition();
      return;
    }
    if (!contexte) {
      return;
    }
    versionStore.getState().definirContexteRepartition({
      versionId: contexte.version.id,
      semestreId: contexte.version.semestreId,
      anneeId: contexte.version.anneeId,
      departementId: contexte.departementId,
      etatVersion: contexte.version.etat,
    });
  }, [contexte, estAutorise]);

  return {
    contexte,
    estChargement: listeQuery.isLoading || versionQuery.isLoading,
    erreur: (listeQuery.error ?? versionQuery.error) as Error | null,
    recharger: () => {
      void listeQuery.refetch();
      void versionQuery.refetch();
    },
  };
}
