// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { create } from 'zustand';
import type { NotificationItem } from '@takt/contracts';

interface NotificationStore {
  notifications: NotificationItem[];
  nbNonLues: number;
  setNotifications: (notifications: NotificationItem[]) => void;
  incrNonLues: () => void;
  decrNonLues: () => void;
}

/**
 * Store Zustand des notifications in-app de l'utilisateur connecté (TAKT-L10-05).
 *
 * Gère l'état local : liste des notifications et compteur de non lues.
 * Le fetching/cache est assuré par le hook `useNotifications` (TanStack Query)
 * défini dans `useNotifications.ts`.
 */
export const notificationStore = create<NotificationStore>((set) => ({
  notifications: [],
  nbNonLues: 0,

  setNotifications: (notifications) => {
    set({
      notifications,
      nbNonLues: notifications.filter((n) => !n.lue).length,
    });
  },

  incrNonLues: () => set((etat) => ({ nbNonLues: etat.nbNonLues + 1 })),
  decrNonLues: () => set((etat) => ({ nbNonLues: Math.max(0, etat.nbNonLues - 1) })),
}));