// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

/** Champs Prisma possibles pour porter la portée d'un département. */
export type ChampPorteeDepartement = 'departementId' | 'id';

/**
 * Applique un filtre de département sur un objet `where` Prisma.
 *
 * - Si `departementIds` est vide (admin/dir) : aucun filtre ajouté.
 * - Sinon, le champ de portée doit être explicite : `departementId` pour
 *   Utilisateur, `id` pour Departement. Cela empêche d'injecter un champ
 *   inexistant dans une requête Prisma.
 */
export function appliquerFiltreDepartement<T extends Record<string, unknown>>(
  where: T,
  departementIds: string[],
  champ: ChampPorteeDepartement = 'departementId',
): T {
  if (!departementIds || departementIds.length === 0) {
    return where;
  }

  return {
    ...where,
    [champ]: { in: departementIds },
  } as T;
}
