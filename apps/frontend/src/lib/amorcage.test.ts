// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { amorcerApi } from './amorcage';
import { userStore } from '../stores/userStore';
import type { SessionUtilisateur } from '../stores/types';

const session: SessionUtilisateur = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'moi@takt.test',
  nom: 'Dupont',
  prenom: 'Marie',
  role: 'admin',
  departementIds: [],
};

function enveloppe(data: unknown, erreur: { code: string } | null): unknown {
  return {
    data,
    error: erreur,
    meta: { requestId: 'req-test', timestamp: '2026-12-06T00:00:00Z' },
  };
}

function reponseJson(statut: number, corps: unknown): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'content-type': 'application/json' },
  });
}

describe('amorçage de session', () => {
  beforeEach(() => {
    localStorage.clear();
    userStore.setState({
      session,
      jetonAcces: null,
      estAuthentifie: false,
      etatSession: 'initialisation',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('restaure la session à partir du cookie refresh sans émettre de requête métier', async () => {
    const fetchMocke = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return reponseJson(200, enveloppe({ accessToken: 'jeton-restaure' }, null));
    });
    vi.stubGlobal('fetch', fetchMocke);

    const initialisation = amorcerApi({ baseUrl: 'http://test.api' });

    expect(userStore.getState().etatSession).toBe('initialisation');
    await initialisation;

    expect(fetchMocke).toHaveBeenCalledTimes(1);
    expect(String(fetchMocke.mock.calls[0]![0])).toBe('http://test.api/auth/refresh');
    expect(fetchMocke.mock.calls[0]![1]?.credentials).toBe('include');
    expect(userStore.getState().etatSession).toBe('authentifie');
    expect(userStore.getState().estAuthentifie).toBe(true);
    expect(userStore.getState().jetonAcces).toBe('jeton-restaure');
  });

  it('partage une seule restoration entre plusieurs appels concurrents', async () => {
    const fetchMocke = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return reponseJson(200, enveloppe({ accessToken: 'jeton-restaure' }, null));
    });
    vi.stubGlobal('fetch', fetchMocke);

    const [premier, second] = await Promise.all([
      amorcerApi({ baseUrl: 'http://test.api' }),
      amorcerApi({ baseUrl: 'http://test.api' }),
    ]);

    expect(premier).toBeUndefined();
    expect(second).toBeUndefined();
    expect(fetchMocke).toHaveBeenCalledTimes(1);
    expect(userStore.getState().etatSession).toBe('authentifie');
    expect(userStore.getState().jetonAcces).toBe('jeton-restaure');
  });

  it('passe en session anonyme si le cookie refresh est invalide', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reponseJson(401, enveloppe(null, { code: 'UNAUTHORIZED' }))),
    );

    await amorcerApi({ baseUrl: 'http://test.api' });

    expect(userStore.getState().etatSession).toBe('anonyme');
    expect(userStore.getState().estAuthentifie).toBe(false);
    expect(userStore.getState().session).toBeNull();
    expect(userStore.getState().jetonAcces).toBeNull();
  });

  it('passe en session anonyme si le refresh échoue sur le réseau', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Échec réseau');
      }),
    );

    await expect(amorcerApi({ baseUrl: 'http://test.api' })).resolves.toBeUndefined();

    expect(userStore.getState().etatSession).toBe('anonyme');
    expect(userStore.getState().estAuthentifie).toBe(false);
    expect(userStore.getState().session).toBeNull();
    expect(userStore.getState().jetonAcces).toBeNull();
  });

  it('ne déclare pas la session authentifiée si l’identité persistée est absente', async () => {
    userStore.setState({ session: null });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reponseJson(200, enveloppe({ accessToken: 'jeton-restaure' }, null))),
    );

    await amorcerApi({ baseUrl: 'http://test.api' });

    expect(userStore.getState().etatSession).toBe('anonyme');
    expect(userStore.getState().estAuthentifie).toBe(false);
    expect(userStore.getState().jetonAcces).toBeNull();
  });

  it('n’appelle pas le refresh lorsqu’aucune session persistée n’existe', async () => {
    userStore.setState({ session: null });
    const fetchMocke = vi.fn(async () => reponseJson(200, enveloppe({ accessToken: 'jeton' }, null)));
    vi.stubGlobal('fetch', fetchMocke);

    await amorcerApi({ baseUrl: 'http://test.api' });

    expect(fetchMocke).not.toHaveBeenCalled();
    expect(userStore.getState().etatSession).toBe('anonyme');
  });
});
