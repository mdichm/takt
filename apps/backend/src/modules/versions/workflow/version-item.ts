// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { type VersionItem } from '@takt/contracts';

/**
 * Shape d’une ligne de version lue depuis Prisma (champs Date possibles) ou
 * déjà sérialisée (champs string). `versVersionItem` normalise en VersionItem
 * (champs string, contrat Zod TAKT-L06-11).
 */
type LigneVersionBrute = {
  id: string;
  semestreId: string;
  anneeId: string;
  etat: string;
  snapshotId: string | null;
  datePublication: Date | string | null | undefined;
  publiePar: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

/**
 * Construit un `VersionItem` à partir d’une ligne Prisma (select 9 champs).
 *
 * Les champs Date sont sérialisés au format ISO 8601 pour le contrat Zod.
 * Aucun fallback `?? ''` n’est autorisé (TAKT-L06-11).
 */
export function versVersionItem(ligne: LigneVersionBrute): VersionItem {
  const toIso = (v: Date | string | null | undefined): string | null | undefined => {
    if (v === null || v === undefined) return v;
    if (typeof v === 'string') return v;
    return v.toISOString();
  };

  return {
    id: ligne.id,
    semestreId: ligne.semestreId,
    anneeId: ligne.anneeId,
    etat: ligne.etat,
    snapshotId: ligne.snapshotId ?? null,
    datePublication: toIso(ligne.datePublication),
    publiePar: ligne.publiePar ?? null,
    createdAt: toIso(ligne.createdAt) as string,
    updatedAt: toIso(ligne.updatedAt) as string,
  } as VersionItem;
}
