// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { notificationStore } from './notificationStore';
import {
  zNotificationListe,
  zNotificationLue,
} from '@takt/contracts';
import type { NotificationItem, NotificationParams } from '@takt/contracts';

/**
 * Hook TanStack Query pour les notifications in-app (TAKT-L10-05).
 *
 * Fournit :
 *  - `notifications` : liste paginée des notifications
 *  - `chargement` : état de chargement
 *  - `erreur` : message d'erreur le cas échéant
 *  - `rafraichir` : rechargement manuel
 *  - `marquerLue(id)` : marquer une notification lue/non lue (optimiste)
 *  - `marquerToutesLues()` : marquer toutes les notifications lues (optimiste)
 */
export function useNotifications(
  params: NotificationParams = { page: 1, pageSize: 20 },
) {
  const queryClient = useQueryClient();

  const {
    data,
    isLoading: chargement,
    error,
    refetch: rafraichir,
  } = useQuery<{ data: unknown[]; meta: { page: number; pageSize: number; total: number } } | null, Error>({
    queryKey: ['notifications', params.page, params.pageSize],
    queryFn: async () => {
      const reponse = await api.get(
        `/notifications?page=${params.page}&pageSize=${params.pageSize}`,
        { schema: zNotificationListe },
      );
      return reponse.data as { data: unknown[]; meta: { page: number; pageSize: number; total: number } } | null;
    },
  });

  // Synchronise le compteur non lues avec le store Zustand
  const notifications = (data?.data ?? []) as NotificationItem[];
  notificationStore.setState({ notifications });

  const marquerLue = useMutation({
    mutationFn: async ({ id, lue }: { id: string; lue: boolean }) => {
      await api.patch(`/notifications/${id}/lue`, { lue }, {
        schema: zNotificationLue,
      });
    },
    onMutate: async ({ id, lue }) => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const precedente = notificationStore.getState().notifications.map((n) =>
        n.id === id ? { ...n, lue, luAt: lue ? new Date().toISOString() : null } : n,
      );
      notificationStore.setState({ notifications: precedente });
      return { precedente };
    },
    onError: (_erreur, _variables, contexte) => {
      if (contexte?.precedente) {
        notificationStore.setState({ notifications: contexte.precedente });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const marquerToutesLues = useMutation({
    mutationFn: async () => {
      await api.patch('/notifications/lu-tout', { lue: true }, {
        schema: zNotificationLue,
      });
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const precedente = notificationStore.getState().notifications.map((n) => ({
        ...n,
        lue: true,
        luAt: new Date().toISOString(),
      }));
      notificationStore.setState({ notifications: precedente });
      return { precedente };
    },
    onError: (_erreur, _variables, contexte) => {
      if (contexte?.precedente) {
        notificationStore.setState({ notifications: contexte.precedente });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  return {
    notifications,
    chargement,
    erreur: error?.message ?? null,
    rafraichir,
    marquerLue: marquerLue.mutateAsync,
    marquerToutesLues: marquerToutesLues.mutateAsync,
    estEnCours: marquerLue.isPending || marquerToutesLues.isPending,
  };
}