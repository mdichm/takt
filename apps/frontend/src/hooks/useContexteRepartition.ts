// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { zVersionListeItem, type VersionItem, type VersionListeItem } from '@takt/contracts';
import { api } from '@/lib/api';
import { normaliserListe, zReponseListeFlexible } from '@/lib/listes-paginees';
import { versionsApi } from '@/lib/versions.api';
import { repartitionApi } from '@/lib/repartition.api';
import { userStore } from '@/stores/userStore';
import { versionStore } from '@/stores/versionStore';
import { DICTIONNAIRE_FR } from '@/i18n/fr';

/** Clé de cache de la liste des versions candidates. */
export const cleVersionsRdep = ['versions', 'rdep', 'contexte'] as const;

/** Contexte RDEP complet, dérivé d'une version et du périmètre de session. */
export interface ContexteRdep {
  version: VersionItem;
  departementId: string;
  libelleDepartement: string;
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

  const departementsQuery = useQuery({
    queryKey: ['referentiels', 'departements'],
    queryFn: () => repartitionApi.listerDepartements(),
    enabled: estAutorise,
    staleTime: 5 * 60 * 1000,
  });

  const version = versionQuery.data ?? null;
  const contexte = useMemo<ContexteRdep | null>(() => {
    if (!version || !departementId || !version.semestreId || !version.anneeId || !version.etat) {
      return null;
    }
    const departement = departementsQuery.data?.items.find(
      (element) => element.id === departementId,
    );
    return {
      version,
      departementId,
      libelleDepartement:
        departement?.libelle ?? DICTIONNAIRE_FR.rdep.libelleDepartementIndisponible,
    };
  }, [version, departementId, departementsQuery.data]);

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
      libelleDepartement: contexte.libelleDepartement,
      etatVersion: contexte.version.etat,
    });
  }, [contexte, estAutorise]);

  return {
    contexte,
    estChargement: listeQuery.isLoading || versionQuery.isLoading || departementsQuery.isLoading,
    erreur: (listeQuery.error ?? versionQuery.error ?? departementsQuery.error) as Error | null,
    recharger: () => {
      void listeQuery.refetch();
      void versionQuery.refetch();
      void departementsQuery.refetch();
    },
  };
}
