// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { GuestGuard } from './GuestGuard';
import { userStore } from '@/stores/userStore';
import type { SessionUtilisateur } from '@/stores/types';
import { REDIRECTION_PAR_DEFAUT } from '../routes';

const Cible = () => <div data-testid="page-cible">Cible</div>;
const Destination = ({ chemin }: { chemin: string }) => (
  <div data-testid="page-destination">{chemin}</div>
);

function sessionUtilisateur(role: string): SessionUtilisateur {
  return {
    id: 'u1',
    email: 'utilisateur@example.takt',
    nom: 'Nom',
    prenom: 'Prenom',
    role: role as SessionUtilisateur['role'],
    departementIds: [],
  };
}

function monter({ session }: { session: SessionUtilisateur | null }) {
  if (session) {
    userStore.setState({ session, estAuthentifie: true });
  } else {
    userStore.setState({ session: null, estAuthentifie: false });
  }
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        {Object.entries(REDIRECTION_PAR_DEFAUT).map(([role, chemin]) => (
          <Route key={role} path={chemin} element={<Destination chemin={chemin} />} />
        ))}
        <Route
          path="/login"
          element={
            <GuestGuard>
              <Cible />
            </GuestGuard>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  userStore.setState({ session: null, estAuthentifie: false });
});
afterEach(() => {
  userStore.setState({ session: null, estAuthentifie: false });
});

describe('GuestGuard', () => {
  it('rend la cible quand non authentifié', () => {
    monter({ session: null });
    expect(screen.getByTestId('page-cible')).toBeInTheDocument();
  });

  it.each(['admin', 'gest', 'rdep', 'dir'] as const)(
    'redirige un rôle %s vers sa destination par défaut',
    (role) => {
      monter({ session: sessionUtilisateur(role) });
      expect(screen.getByTestId('page-destination')).toHaveTextContent(
        REDIRECTION_PAR_DEFAUT[role],
      );
      expect(screen.queryByTestId('page-cible')).not.toBeInTheDocument();
    },
  );
});
