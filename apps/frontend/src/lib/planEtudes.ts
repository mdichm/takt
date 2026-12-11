// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import type { PlanEtudes, PlanEtudesMatiere, PlanEtudesResolution } from '@takt/contracts';

/**
 * Résolution non ambiguë du plan d'études (ANO-02).
 *
 * Un plan d'études est unique par `(niveauId, anneeUniversitaireId,
 * semestreId)` et rattaché à un département. Un département pouvant couvrir
 * plusieurs niveaux, la clé de résolution retenue au niveau écran est
 * `(departementId, anneeId, semestreId)`.
 */

/**
 * Filtre les plans d'études selon la clé de résolution.
 *
 * Le filtrage est appliqué côté client en plus des filtres serveur : il
 * garantit qu'un plan d'une autre année universitaire ou d'un autre semestre
 * ne puisse jamais être retenu, même si l'API renvoyait un jeu plus large.
 */
export function filtrerPlansParResolution(
  plans: readonly PlanEtudes[],
  resolution: PlanEtudesResolution,
): PlanEtudes[] {
  return plans.filter(
    (plan) =>
      plan.departementId === resolution.departementId &&
      plan.anneeUniversitaireId === resolution.anneeId &&
      plan.semestreId === resolution.semestreId,
  );
}

/**
 * Fusionne les matières de plusieurs plans d'études.
 *
 * Une même matière peut figurer dans plusieurs plans (un par niveau du
 * département) : elle n'est retenue qu'une fois, afin que le volume prévu ne
 * soit pas compté plusieurs fois.
 */
export function fusionnerMatieresPlan(
  matieresParPlan: readonly (readonly PlanEtudesMatiere[])[],
): PlanEtudesMatiere[] {
  const parMatiere = new Map<string, PlanEtudesMatiere>();
  for (const matieres of matieresParPlan) {
    for (const matiere of matieres) {
      if (!parMatiere.has(matiere.matiereId)) {
        parMatiere.set(matiere.matiereId, matiere);
      }
    }
  }
  return [...parMatiere.values()];
}
