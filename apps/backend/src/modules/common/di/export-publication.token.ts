// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import type { PrismaClient } from '@takt/db';

/**
 * Jeton d’injection du service de publication d’exports.
 *
 * Motif d’architecture (inversion de contrôle) : le module `versions`
 * ne peut pas importer `exports` (matrice de dépendances, pas de cycle).
 * Ce jeton défini dans `common` est lié à l’implémentation
 * `ExportsPublicationService` (module `exports`) et injecté par
 * `PublishService`.
 *
 * Dépend uniquement de `common` (PrismaClient en type uniquement).
 */
export const EXPORT_PUBLICATION = Symbol('EXPORT_PUBLICATION');

/**
 * Contrat de publication d’exports liés à une version.
 */
export interface IExportPublication {
  /**
   * Crée les lignes `Export` (xlsx, pdf, ics) pour une version.
   * Doit être appelé dans une transaction Prisma (`tx`) pour garantir
   * l’atomicité avec le passage de la version en `publie`.
   *
   * @param tx - Client Prisma transactionnel
   * @param versionId - Identifiant de la version publiée
   * @param formats - Formats demandés ('xlsx' | 'pdf' | 'ics')
   * @returns IDs des lignes Export créées
   */
  creerDemandesExport(
    tx: PrismaClient,
    versionId: string,
    formats: readonly string[],
  ): Promise<{ exportIds: string[] }>;

  /**
   * Enfile les jobs pg-boss de génération d’export.
   * Appelé après commit de la transaction.
   *
   * @param exportIds - IDs des lignes Export créées
   * @param formats - Formats demandés, dans le même ordre que `exportIds`
   * @param versionId - Identifiant de la version publiée
   * @returns IDs des jobs pg-boss enfilés
   */
  enfilerJobsExport(
    exportIds: string[],
    formats: readonly string[],
    versionId: string,
  ): Promise<{ jobIds: string[] }>;
}
