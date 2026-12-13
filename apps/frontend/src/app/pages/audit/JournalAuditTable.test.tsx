// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { JournalAuditTable } from './JournalAuditTable';

const entrees = [
  {
    id: 'a1',
    horodatage: '2026-12-06T00:00:00.000Z',
    action: 'CREATION',
    entite: 'Version',
    entiteId: 'v1',
    utilisateurId: null,
    utilisateurEmail: 'admin@takt.test',
    metadonnees: null,
  },
];

describe('JournalAuditTable', () => {
  it('affiche les lignes quand l’état est succès', () => {
    render(
      <JournalAuditTable
        entrees={entrees}
        meta={{ page: 1, pageSize: 20, total: 1 }}
        etat="succès"
        surChangementPage={() => {}}
        surTri={() => {}}
        surReessayer={() => {}}
      />,
    );
    expect(screen.getByRole('grid')).toBeInTheDocument();
    expect(screen.getByText('CREATION')).toBeInTheDocument();
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(
      screen.getByRole('navigation', { name: 'Pagination du journal d’audit' }),
    ).toBeInTheDocument();
  });

  it('affiche l’état vide sans squelette', () => {
    render(
      <JournalAuditTable
        entrees={[]}
        meta={{ page: 1, pageSize: 20, total: 0 }}
        etat="vide"
        surChangementPage={() => {}}
        surTri={() => {}}
        surReessayer={() => {}}
      />,
    );
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.getByText('Aucune donnée')).toBeInTheDocument();
  });
});
