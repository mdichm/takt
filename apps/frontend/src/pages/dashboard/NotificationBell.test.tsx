// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { type ReactElement } from 'react';
import { NotificationBell } from './NotificationBell';
import { notificationStore } from '@/stores/notificationStore';

const queryClient = new QueryClient();

const renderAvecQuery = (element: ReactElement) =>
  render(
    <QueryClientProvider client={queryClient}>{element}</QueryClientProvider>,
  );

describe('NotificationBell', () => {
  beforeEach(() => {
    notificationStore.setState({ notifications: [], nbNonLues: 0 });
    queryClient.clear();
  });

  afterEach(() => {
    notificationStore.setState({ notifications: [], nbNonLues: 0 });
  });

  it('affiche le bouton cloche sans badge quand aucune notification', () => {
    renderAvecQuery(<NotificationBell aria-label="Notifications" />);
    const bouton = screen.getByRole('button', { name: /Notifications/i });
    expect(bouton).toBeInTheDocument();
    expect(bouton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('1')).not.toBeInTheDocument();
  });

  it('rend sans planter quand le store contient des notifications', () => {
    notificationStore.setState({
      notifications: [
        {
          id: 'n-1',
          utilisateurId: 'u-1',
          type: 'TEST',
          titre: 'Nouvelle notification',
          message: 'Un message de test',
          lue: false,
          luAt: null,
          payload: null,
          createdAt: '2026-11-30T10:00:00Z',
        },
      ],
      nbNonLues: 1,
    });
    renderAvecQuery(<NotificationBell aria-label="Notifications" />);
    expect(screen.getByRole('button', { name: /Notifications/i })).toBeInTheDocument();
  });
});
