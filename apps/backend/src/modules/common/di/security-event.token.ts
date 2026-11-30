// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { TypeEvenementSecurite } from '@takt/contracts';

/**
 * Jeton d’injection de l’émetteur d’événements de sécurité.
 *
 * Motif d’architecture (inversion de contrôle) : les modules `planning` et
 * `exports` ne peuvent pas importer `audit` (matrice de dépendances, pas de
 * cycle, voir `module-dependencies.ts`). Ce jeton défini dans `common` est
 * lié à l’implémentation `SecurityEventService` (module `audit`,
 * déclaré `@Global()`) et injecté par `bail`, `export-download`,
 * `auth` et `users` sans import direct de `audit`.
 *
 * Dépend uniquement de `common`.
 */
export const SECURITY_EVENT = Symbol('SECURITY_EVENT');

/**
 * Contrat d’émission d’un événement de sécurité (journal asynchrone,
 * ticket TAKT-L10-06).
 */
export interface ISecurityEventEmitter {
  /**
   * Émet un événement de sécurité.
   *
   * L’écriture est asynchrone (file pg-boss `security.event`) avec un
   * « fail-safe » : si pg-boss est indisponible, l’événement est écrit
   * directement dans `SecurityEvent` afin de ne jamais perdre d’événement
   * de sécurité.
   *
   * @param type - Type d’événement (liste fermée, voir `zTypeEvenementSecurite`)
   * @param donnees - `utilisateurId`, `ip`, `userAgent`, `details` (JSONB)
   * @returns identifiant de l’événement écrit
   */
  enregistrer(
    type: TypeEvenementSecurite,
    donnees: {
      utilisateurId?: string;
      ip?: string;
      userAgent?: string;
      details?: Record<string, unknown>;
    },
  ): Promise<string>;
}
