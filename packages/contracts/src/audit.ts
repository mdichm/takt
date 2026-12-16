// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from 'zod';
import { zUuid, zDateIso, zPaginationQuery, zSearchFilter } from './common';

/**
 * Contrats Zod pour la consultation et l'export du journal d'audit (TAKT-L11-01).
 * Conforme ST_TAKT §3.3 (enveloppe { data, error, meta }) et §3.4 (catalogue d'erreurs).
 * Accès réservé au rôle 'admin' (EX-DAT-05, TE-SEC-05).
 */

/** Entrée d'audit retournée par l'API de consultation. */
export const zAuditEntree = z.object({
  id: zUuid,
  action: z.string().trim().min(1),
  horodatage: zDateIso,
  utilisateurId: zUuid.nullable(),
  utilisateurEmail: z.string().email().nullable(),
  entite: z.string().trim().min(1),
  entiteId: z.string().trim().min(1).nullable(),
  metadonnees: z.unknown().nullable(),
});

export type AuditEntree = z.infer<typeof zAuditEntree>;

/**
 * Filtre de date : date du jour (`AAAA-MM-JJ`) ou horodatage ISO 8601.
 *
 * Les écrans d'audit saisissent des dates calendaires ; le backend les
 * convertit en bornes temporelles.
 */
export const zDateFiltre = z.union([
  zDateIso,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (format attendu : AAAA-MM-JJ)'),
]);

/** Filtres de consultation du journal d'audit (étend zAudit de versions.ts). */
export const zAuditFiltres = zPaginationQuery
  .merge(zSearchFilter)
  .merge(
    z.object({
      action: z.string().trim().min(1).optional(),
      entite: z.string().trim().min(1).optional(),
      entiteId: z.string().trim().min(1).optional(),
      utilisateurId: zUuid.optional(),
      dateFrom: zDateFiltre.optional(),
      dateTo: zDateFiltre.optional(),
    })
  )
  .refine(
    (v) => v.dateFrom === undefined || v.dateTo === undefined || new Date(v.dateFrom) <= new Date(v.dateTo),
    { message: 'La date de début doit être antérieure ou égale à la date de fin', path: ['dateTo'] },
  );

export type AuditFiltres = z.infer<typeof zAuditFiltres>;

/** Événement de sécurité retourné par l'API /security. */
export const zSecurityEventEntree = z.object({
  id: zUuid,
  type: z.string().trim().min(1),
  createdAt: zDateIso,
  utilisateurId: zUuid.nullable(),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
  details: z.unknown().nullable(),
});

export type SecurityEventEntree = z.infer<typeof zSecurityEventEntree>;

/**
 * Type d'événement de sécurité (exigences EX-SEC-01, TAKT-L10-06).
 * Liste fermée des 6 types métier émises par le journal de sécurité.
 */
export const zTypeEvenementSecurite = z.enum([
  'LOGIN_FAILED',
  'LOGIN_SUCCESS',
  'PASSWORD_CHANGED',
  'ROLE_CHANGED',
  'FORCE_LOCK_RELEASE',
  'EXPORT_DOWNLOAD',
]);

export type TypeEvenementSecurite = z.infer<typeof zTypeEvenementSecurite>;

/** Filtres pour les événements de sécurité. */
export const zSecurityEventFiltres = zPaginationQuery
  .merge(zSearchFilter)
  .merge(
    z.object({
      type: z.string().trim().min(1).optional(),
      utilisateurId: zUuid.optional(),
      dateFrom: zDateFiltre.optional(),
      dateTo: zDateFiltre.optional(),
    })
  )
  .refine(
    (v) => v.dateFrom === undefined || v.dateTo === undefined || new Date(v.dateFrom) <= new Date(v.dateTo),
    { message: 'La date de début doit être antérieure ou égale à la date de fin', path: ['dateTo'] },
  );

export type SecurityEventFiltres = z.infer<typeof zSecurityEventFiltres>;

/** Réponse d'export CSV : métadonnées du fichier généré. */
export const zAuditExport = z.object({
  nbLignes: z.number().int().nonnegative(),
  periodeFrom: zDateIso.nullable(),
  periodeTo: zDateIso.nullable(),
});

export type AuditExport = z.infer<typeof zAuditExport>;