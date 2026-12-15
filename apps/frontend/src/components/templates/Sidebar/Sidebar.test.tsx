// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { userStore } from '@/stores/userStore';
import type { SessionUtilisateur } from '@/stores/types';

function sessionUtilisateur(role: SessionUtilisateur['role']): SessionUtilisateur {
  return {
    id: 'u1',
    email: 'utilisateur@example.takt',
    nom: 'Nom',
    prenom: 'Prenom',
    role,
    departementIds: [],
  };
}

beforeEach(() => {
  act(() => {
    userStore.setState({ session: null, estAuthentifie: false });
  });
});
afterEach(() => {
  act(() => {
    userStore.setState({ session: null, estAuthentifie: false });
  });
});

describe('Sidebar (filtrage par rôle, UI_ARBORESCENCE §1)', () => {
  function monter(role: SessionUtilisateur['role'] | null, chemin = '/') {
    act(() => {
      userStore.setState({
        session: role ? sessionUtilisateur(role) : null,
        estAuthentifie: !!role,
      });
    });
    return render(
      <MemoryRouter initialEntries={[chemin]}>
        <Sidebar />
      </MemoryRouter>,
    );
  }

  it('admin voit 8 entrées : 4 dédiés admin + EC-GES-01 partagé + EC-GES-10 partagé + 2 transversaux', () => {
    const { container } = monter('admin');
    const entries = container.querySelectorAll('[data-testid^="sidebar-entry-"]');
    expect(entries).toHaveLength(8);
    expect(screen.getByTestId('sidebar-entry-EC-ADM-01')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-entry-EC-GES-01')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-entry-EC-GES-10')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-entry-EC-COM-02')).toBeInTheDocument();
  });

  it('gest voit 14 entrées : 12 dédiés gest + 2 transversaux', () => {
    const { container } = monter('gest');
    const entries = container.querySelectorAll('[data-testid^="sidebar-entry-"]');
    expect(entries).toHaveLength(14);
    expect(screen.getByTestId('sidebar-entry-EC-GES-01')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-entry-EC-COM-03')).toBeInTheDocument();
  });

  it('rdep voit 7 entrées : 5 dédiés rdep + 2 transversaux', () => {
    const { container } = monter('rdep');
    const entries = container.querySelectorAll('[data-testid^="sidebar-entry-"]');
    expect(entries).toHaveLength(7);
    expect(screen.getByTestId('sidebar-entry-EC-RDEP-01')).toBeInTheDocument();
  });

  it('dir voit 7 entrées : 5 dédiés dir + 2 transversaux', () => {
    const { container } = monter('dir');
    const entries = container.querySelectorAll('[data-testid^="sidebar-entry-"]');
    expect(entries).toHaveLength(7);
    expect(screen.getByTestId('sidebar-entry-EC-DIR-01')).toBeInTheDocument();
  });

  it('n affiche pas l écran de connexion EC-COM-01 dans la sidebar', () => {
    const { container } = monter('admin');
    expect(container.querySelector('[data-testid="sidebar-entry-EC-COM-01"]')).toBeNull();
  });

  it('sans session, aucune entrée dédiée n est affichée', () => {
    const { container } = monter(null);
    const entries = container.querySelectorAll('[data-testid^="sidebar-entry-"]');
    expect(entries).toHaveLength(0);
  });

  it('affiche les libellés français des écrans plutôt que leurs codes techniques', () => {
    monter('admin');

    expect(screen.getByTestId('sidebar-entry-EC-COM-02')).toHaveTextContent('Tableau de bord');
    expect(screen.getByTestId('sidebar-entry-EC-ADM-01')).toHaveTextContent('Gestion des utilisateurs');
    expect(screen.getByTestId('sidebar-entry-EC-ADM-02')).toHaveTextContent('Référentiels durables');
    expect(screen.getByTestId('sidebar-entry-EC-ADM-03')).toHaveTextContent('Paramètres système');
    expect(screen.getByTestId('sidebar-entry-EC-ADM-04')).toHaveTextContent('Journal d’audit');
    expect(screen.getByTestId('sidebar-entry-EC-GES-01')).toHaveTextContent('Initialisation année/semestre');
    expect(screen.getByTestId('sidebar-entry-EC-GES-10')).toHaveTextContent('Archivage d’une version');
    expect(screen.getByTestId('sidebar-entry-EC-COM-03')).toHaveTextContent('Profil utilisateur');

    const codesAffiches = screen
      .getAllByRole('link')
      .map((lien) => lien.textContent ?? '')
      .filter((texte) => texte.startsWith('EC-'));
    expect(codesAffiches).toEqual([]);
  });

  it('applique les classes de navigation et marque le lien actif', () => {
    monter('admin', '/admin/referentiels');

    const navigation = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(navigation).toHaveClass('sidebar__navigation');

    for (const lien of screen.getAllByRole('link')) {
      expect(lien).toHaveClass('sidebar__link');
    }

    expect(screen.getByTestId('sidebar-entry-EC-ADM-02')).toHaveClass('active');
    expect(screen.getByTestId('sidebar-entry-EC-ADM-01')).not.toHaveClass('active');
  });
});
