// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

/** Noms des files pg-boss pour les exports de publication. */
export const QUEUE_EXPORT_XLSX = 'export.xlsx';
export const QUEUE_EXPORT_PDF = 'export.pdf';
export const QUEUE_EXPORT_ICS = 'export.ics';

/** Formats d’export déclenchés à la publication (L10-01). */
export const FORMATS_EXPORT = ['xlsx', 'pdf', 'ics'] as const;

/** Type d’un format d’export supporté. */
export type FormatExport = (typeof FORMATS_EXPORT)[number];

/** Correspondance format → nom de file pg-boss. */
export const QUEUE_PAR_FORMAT: Record<FormatExport, string> = {
  xlsx: QUEUE_EXPORT_XLSX,
  pdf: QUEUE_EXPORT_PDF,
  ics: QUEUE_EXPORT_ICS,
};
