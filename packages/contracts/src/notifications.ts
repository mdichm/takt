// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from 'zod';

import { zDateIso, zUuid } from './common';

/**
 * Schéma d'une notification in-app (lecture).
 * Ticket : TAKT-L10-05 — ST_TAKT §3.1, §3.2 et TE-API-02.
 */
export const zNotificationItem = z.object({
  id: zUuid,
  utilisateurId: zUuid,
  type: z.string().min(1, 'Le type de notification est obligatoire'),
  titre: z.string().min(1, 'Le titre est obligatoire'),
  message: z.string().min(1, 'Le message est obligatoire'),
  lue: z.boolean(),
  luAt: zDateIso.nullable(),
  payload: z.record(z.string(), z.unknown()).nullable(),
  createdAt: zDateIso,
});

/**
 * Schéma des paramètres de filtrage/pagination pour la liste des notifications.
 */
export const zNotificationParams = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  lue: z.boolean().optional(),
  type: z.string().optional(),
});

/**
 * Schéma de réponse paginée de notifications.
 */
export const zNotificationListe = z.object({
  data: z.array(zNotificationItem),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

/**
 * Schéma d'un identifiant de notification (paramètre de route).
 */
export const zNotificationId = zUuid;

/**
 * Schéma pour marquer une notification comme lue / non lue.
 */
export const zNotificationLue = z.object({
  lue: z.boolean(),
});

export type NotificationItem = z.infer<typeof zNotificationItem>;
export type NotificationParams = z.infer<typeof zNotificationParams>;
export type NotificationListe = z.infer<typeof zNotificationListe>;
export type NotificationLue = z.infer<typeof zNotificationLue>;