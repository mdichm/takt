// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Jeton d’injection du service de notification de publication.
 *
 * Motif d’architecture (inversion de contrôle) : le module `versions`
 * ne peut pas importer `notifications` (matrice de dépendances, pas de cycle).
 * Ce jeton défini dans `common` est lié à l’implémentation
 * `PublicationNotificationService` (module `notifications`, déclaré `@Global()`)
 * et injecté par `PublishService`.
 *
 * Dépend uniquement de `common`.
 */
export const NOTIFICATION_PUBLICATION = Symbol('NOTIFICATION_PUBLICATION');

/**
 * Contrat de notification et diffusion SSE d’une publication de version.
 */
export interface INotificationPublication {
  /**
   * Notifie les parties prenantes qu’une version a été publiée et diffuse
   * les événements SSE `notification` et `version.published`.
   *
   * @param versionId - Identifiant de la version publiée
   * @param utilisateurId - Identifiant de l’utilisateur ayant déclenché la publication
   * @param semestreId - Identifiant du semestre
   * @param anneeId - Identifiant de l’année universitaire
   * @param datePublication - Date/heure de publication
   * @returns IDs des notifications créées
   */
  publier(
    versionId: string,
    utilisateurId: string,
    semestreId: string,
    anneeId: string,
    datePublication: Date,
  ): Promise<{ notificationIds: string[] }>;
}
