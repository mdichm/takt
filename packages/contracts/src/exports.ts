// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from 'zod';
import { zDateIso, zUuid } from './common';

/** Lancement d’un export. */
export const zExport = z.object({
  versionId: zUuid,
  format: z.enum(['xlsx', 'pdf', 'ics']),
});

/** Identifiant d’export dans l’URL. */
export const zExportParams = z.object({
  id: zUuid,
});

/** Jeton pré-signé dans la query string de téléchargement. */
export const zExportTokenQuery = z.object({
  token: z.string().trim().min(1, 'Le jeton de téléchargement est obligatoire'),
});

/** Statut déduit d’un export (pas de migration, pas de persistance echec). */
export const zStatutExport = z.enum(['en_cours', 'pret', 'expire']);

/** Item d’export en lecture seule (miroir de la ligne Prisma `Export`). */
export const zExportItem = z.object({
  id: zUuid,
  versionId: zUuid,
  format: z.enum(['xlsx', 'pdf', 'ics']),
  cheminFichier: z.string(),
  dateGeneration: zDateIso,
  statut: zStatutExport.optional(),
  tailleOctets: z.number().int().nonnegative().optional(),
  url: z.string().url().optional(),
  expiresAt: zDateIso.nullish().optional(),
});

/** Réponse paginée de l’endpoint liste des exports. */
export const zExportListe = z.object({
  items: z.array(zExportItem),
  meta: z.object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    total: z.number().int().nonnegative(),
  }),
});

export type ExportInput = z.infer<typeof zExport>;
export type ExportParams = z.infer<typeof zExportParams>;
export type ExportTokenQuery = z.infer<typeof zExportTokenQuery>;
export type StatutExport = z.infer<typeof zStatutExport>;
export type ExportItem = z.infer<typeof zExportItem>;
export type ExportListe = z.infer<typeof zExportListe>;
