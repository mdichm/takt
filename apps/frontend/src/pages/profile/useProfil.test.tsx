// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { userStore } from '@/stores/userStore';
import { profilApi } from './profil.api';
import { useProfil } from './useProfil';

vi.mock('./profil.api', () => ({
  profilApi: { getProfil: vi.fn() },
}));

function enveloppe({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useProfil', () => {
  it('ne lance pas la requête pendant l’initialisation', async () => {
    vi.mocked(profilApi.getProfil).mockClear();
    userStore.setState({ etatSession: 'initialisation', session: null, estAuthentifie: false });
    renderHook(() => useProfil(), { wrapper: enveloppe });
    await waitFor(() => expect(profilApi.getProfil).not.toHaveBeenCalled());
  });

  it('ne lance pas la requête pour une session anonyme', async () => {
    vi.mocked(profilApi.getProfil).mockClear();
    userStore.setState({ etatSession: 'anonyme', session: null, estAuthentifie: false });
    renderHook(() => useProfil(), { wrapper: enveloppe });
    await waitFor(() => expect(profilApi.getProfil).not.toHaveBeenCalled());
  });

  it('charge le profil pour une session authentifiée', async () => {
    const profil = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'rdep@takt.test',
      nom: 'Responsable',
      prenom: 'Département',
      role: 'rdep' as const,
      departementId: '22222222-2222-4222-8222-222222222222',
      departementCode: 'RDEP',
      notificationsEmail: true,
      notificationsInApp: true,
      createdAt: '2026-12-06T00:00:00.000Z',
      updatedAt: '2026-12-06T00:00:00.000Z',
    };
    vi.mocked(profilApi.getProfil).mockResolvedValue({ data: profil, meta: { requestId: 'r', timestamp: 't' } });
    userStore.setState({ etatSession: 'authentifie', estAuthentifie: true });
    const { result } = renderHook(() => useProfil(), { wrapper: enveloppe });
    await waitFor(() => expect(result.current.profil).toEqual(profil));
    expect(profilApi.getProfil).toHaveBeenCalledTimes(1);
  });
});
