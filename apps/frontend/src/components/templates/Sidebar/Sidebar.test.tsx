// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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
  userStore.setState({ session: null, estAuthentifie: false });
});
afterEach(() => {
  userStore.setState({ session: null, estAuthentifie: false });
});

describe('Sidebar (filtrage par rôle, UI_ARBORESCENCE §1)', () => {
  function monter(role: SessionUtilisateur['role'] | null) {
    userStore.setState({ session: role ? sessionUtilisateur(role) : null, estAuthentifie: !!role });
    return render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar />
      </MemoryRouter>,
    );
  }

  it('admin voit 8 entrées avec des libellés français lisibles', () => {
    const { container } = monter('admin');
    const entries = container.querySelectorAll('[data-testid^="sidebar-entry-"]');
    expect(entries).toHaveLength(8);
    expect(screen.getByRole('link', { name: 'Tableau de bord' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Profil utilisateur' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gestion des utilisateurs' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Référentiels durables' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Paramètres système' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Journal d’audit' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Initialisation année/semestre' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Archivage d’une version' })).toBeInTheDocument();
  });

  it('n’affiche aucun code technique EC-* comme texte de navigation', () => {
    monter('admin');
    const liens = screen.getAllByRole('link');
    for (const lien of liens) {
      expect(lien.textContent).not.toMatch(/^EC-[A-Z]+-\d{2}$/);
    }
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
});
