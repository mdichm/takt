// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { repartitionApi } from '@/lib/repartition.api';
import { userStore } from '@/stores/userStore';
import { versionStore } from '@/stores/versionStore';
import { useContexteRepartition } from './useContexteRepartition';

vi.mock('@/lib/api', () => ({
  api: { get: vi.fn() },
}));

vi.mock('@/lib/repartition.api', () => ({
  repartitionApi: {
    listerDepartements: vi.fn(),
  },
}));

const departementRdepId = '22222222-2222-4222-8222-222222222222';

const sessionRdep = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'rdep@takt.test',
  nom: 'Responsable',
  prenom: 'Département',
  role: 'rdep' as const,
  departementIds: [departementRdepId],
};

const version = {
  id: '33333333-3333-4333-8333-333333333333',
  semestreId: '44444444-4444-4444-8444-444444444444',
  anneeId: '55555555-5555-4555-8555-555555555555',
  etat: 'initial' as const,
  snapshotId: null,
  datePublication: null,
  publiePar: null,
  createdAt: '2026-12-06T00:00:00.000Z',
  updatedAt: '2026-12-06T00:00:00.000Z',
  libelle: '2026-2027 · S1',
};

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useContexteRepartition', () => {
  it('ne publie aucun contexte sans département autorisé', async () => {
    vi.mocked(api.get).mockClear();
    userStore.setState({
      etatSession: 'authentifie',
      estAuthentifie: true,
      session: { ...sessionRdep, departementIds: [] },
    });
    versionStore.getState().reinitialiser();

    renderHook(() => useContexteRepartition(), { wrapper });

    await waitFor(() => expect(api.get).not.toHaveBeenCalled());
    expect(versionStore.getState().contexteRepartition).toBeNull();
  });

  it('garde un libellé lisible si la résolution du département échoue', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({
        data: { items: [version], meta: { page: 1, pageSize: 50, total: 1 } },
        meta: { requestId: 'r', timestamp: 't' },
      })
      .mockResolvedValueOnce({
        data: version,
        meta: { requestId: 'r2', timestamp: 't2' },
      });
    vi.mocked(repartitionApi.listerDepartements).mockRejectedValue(
      new Error('référentiel indisponible'),
    );
    userStore.setState({
      etatSession: 'authentifie',
      estAuthentifie: true,
      session: sessionRdep,
    });
    versionStore.getState().reinitialiser();

    const { result } = renderHook(() => useContexteRepartition(), { wrapper });

    await waitFor(() => expect(result.current.contexte).not.toBeNull());
    expect(result.current.contexte?.libelleDepartement).toBe('Département de portée');
    expect(result.current.contexte?.libelleDepartement).not.toContain(departementRdepId);
  });

  it('publie un contexte complet depuis une version initiale', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({
        data: { items: [version], meta: { page: 1, pageSize: 50, total: 1 } },
        meta: { requestId: 'r', timestamp: 't' },
      })
      .mockResolvedValueOnce({
        data: version,
        meta: { requestId: 'r2', timestamp: 't2' },
      });
    vi.mocked(repartitionApi.listerDepartements).mockResolvedValue({
      items: [
        {
          id: departementRdepId,
          code: 'INFO',
          libelle: 'Informatique',
          etablissementId: '66666666-6666-4666-8666-666666666666',
        },
      ],
      meta: { page: 1, pageSize: 50, total: 1 },
    });
    userStore.setState({
      etatSession: 'authentifie',
      estAuthentifie: true,
      session: sessionRdep,
    });
    versionStore.getState().reinitialiser();

    const { result } = renderHook(() => useContexteRepartition(), { wrapper });

    await waitFor(() => expect(result.current.contexte).not.toBeNull());
    expect(versionStore.getState().contexteRepartition).toEqual({
      versionId: version.id,
      semestreId: version.semestreId,
      anneeId: version.anneeId,
      departementId: sessionRdep.departementIds[0],
      libelleDepartement: 'Informatique',
      etatVersion: 'initial',
    });
  });
});
