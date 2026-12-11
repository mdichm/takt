// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { expectAccessible } from '@/test/a11y';
import DashboardPage from './DashboardPage';

vi.mock('./useDashboardVersions', () => ({
  useDashboardVersions: vi.fn(() => ({
    versions: [],
    total: 0,
    page: 1,
    pageSize: 20,
    estChargement: false,
    erreur: null,
    revalider: vi.fn(),
  })),
}));

vi.mock('./NotificationBell', () => ({
  NotificationBell: () => <button type="button">Notifications</button>,
}));

describe('DashboardPage — accessibilité', () => {
  it('associe un nom accessible au sélecteur de délai', () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('Rafraîchissement automatique')).toBeInTheDocument();
  });

  it('ne produit aucune violation axe', async () => {
    const { container } = render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    await expectAccessible(container.firstElementChild as HTMLElement | null);
  });
});
