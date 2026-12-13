// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { deconnecterSession } from './deconnexion';
import { userStore } from '@/stores/userStore';

vi.mock('./api', () => ({
  api: {
    post: vi.fn(),
  },
}));

function authentifier(): void {
  userStore.setState({
    session: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'admin@takt.test',
      nom: 'Admin',
      prenom: 'Système',
      role: 'admin',
      departementIds: [],
    },
    jetonAcces: 'jeton-en-memoire',
    estAuthentifie: true,
    etatSession: 'authentifie',
  });
}

describe('deconnecterSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authentifier();
  });

  it('appelle le logout par cookie sans tenter de refresh puis purge la session', async () => {
    vi.mocked(api.post).mockResolvedValue({
      data: {},
      meta: { requestId: 'test', timestamp: '2026-12-13T00:00:00.000Z' },
    });

    await deconnecterSession();

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith('/auth/logout', {}, { sansRefresh: true });
    expect(userStore.getState().estAuthentifie).toBe(false);
    expect(userStore.getState().session).toBeNull();
    expect(userStore.getState().jetonAcces).toBeNull();
  });

  it('purge la session locale même si le logout distant échoue', async () => {
    vi.mocked(api.post).mockRejectedValue(new Error('réseau indisponible'));

    await expect(deconnecterSession()).resolves.toBeUndefined();

    expect(api.post).toHaveBeenCalledTimes(1);
    expect(userStore.getState().estAuthentifie).toBe(false);
    expect(userStore.getState().session).toBeNull();
    expect(userStore.getState().jetonAcces).toBeNull();
  });
});
