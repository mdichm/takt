// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Header } from './Header';
import { userStore } from '@/stores/userStore';
import { themeStore } from '@/app/theme/themeStore';
import { api } from '@/lib/api';
import type { SessionUtilisateur } from '@/stores/types';

vi.mock('@/lib/api', () => ({
  api: {
    post: vi.fn().mockResolvedValue({
      data: {},
      meta: { requestId: 'test', timestamp: '2026-12-13T00:00:00.000Z' },
    }),
  },
}));

const sessionAdmin: SessionUtilisateur = {
  id: 'u1',
  email: 'jean.dupont@example.takt',
  nom: 'Dupont',
  prenom: 'Jean',
  role: 'admin',
  departementIds: [],
};

beforeEach(() => {
  userStore.setState({ session: null, estAuthentifie: false });
  localStorage.removeItem('takt-theme');
  themeStore.setState({ theme: 'normal' });
});
afterEach(() => {
  cleanup();
  userStore.setState({ session: null, estAuthentifie: false });
});

function monter() {
  userStore.setState({ session: sessionAdmin, estAuthentifie: true });
  return render(
    <MemoryRouter>
      <Header />
    </MemoryRouter>,
  );
}

describe('Header', () => {
  it('affiche le logo, l’utilisateur, le switch de thème et la déconnexion', () => {
    monter();
    expect(screen.getByRole('img', { name: 'TAKT' })).toHaveAttribute(
      'src',
      '/brand/TAKT_logo_compact.svg',
    );
    expect(screen.getByTestId('header-utilisateur')).toHaveTextContent('Jean Dupont');
    expect(screen.getByTestId('theme-switch')).toBeInTheDocument();
    expect(screen.getByTestId('deconnexion')).toBeInTheDocument();
  });

  it('passe le thème en ramadan au clic sur le switch', () => {
    monter();
    fireEvent.click(screen.getByTestId('theme-switch'));
    expect(themeStore.getState().theme).toBe('ramadan');
    expect(screen.getByTestId('theme-switch')).toHaveTextContent('Passer en Normal');
  });

  it('révoque la session serveur puis purge la session locale', async () => {
    monter();

    fireEvent.click(screen.getByTestId('deconnexion'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/logout', {}, { sansRefresh: true });
    });
    await waitFor(() => {
      expect(userStore.getState().estAuthentifie).toBe(false);
      expect(userStore.getState().session).toBeNull();
    });
  });
});
