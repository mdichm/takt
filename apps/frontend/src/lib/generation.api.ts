// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from 'zod';
import { api } from './api';
import { normaliserListe, type ListePaginee } from './listes-paginees';
import { validerReponseApi } from './validation';
import {
  zEnvelope,
  zGenerationItem,
  type GenerationItem,
  zGenerationList,
  type GenerationList,
  type GenerationStatut,
  zScenario,
  type Scenario,
  zScenarioSelectReponse,
  type ScenarioSelectReponse,
  zGenerationStatut,
  zUuid,
} from '@takt/contracts';

/*──────────────────────────────────────────────────────────────────────────────
  API Générations (EC-GES-04)
──────────────────────────────────────────────────────────────────────────────*/

export const generationApi = {
  /** Vérifie les préconditions de lancement (GET /generations/preconditions). */
  async verifierPreconditions(versionId: string): Promise<{
    satisfaites: boolean;
    violations: unknown[];
    avertissements: unknown[];
  }> {
    const reponse = await api.get<unknown>(
      `/generations/preconditions?versionId=${encodeURIComponent(versionId)}`,
    );
    return reponse.data as {
      satisfaites: boolean;
      violations: unknown[];
      avertissements: unknown[];
    };
  },

  /** Lance une génération (POST /generations, 202 ACCEPTED). */
  async lancer(versionId: string): Promise<GenerationItem> {
    const reponse = await api.post<GenerationItem>(
      '/generations',
      { versionId },
      { schema: zEnvelope(zGenerationItem) },
    );
    if (!reponse.data) {
      throw new Error('Aucune génération retournée au lancement.');
    }
    return reponse.data;
  },

  /** Liste des générations d'une version (GET /generations). */
  async lister(versionId: string): Promise<ListePaginee<GenerationItem>> {
    const reponse = await api.get<unknown>(
      `/generations?versionId=${encodeURIComponent(versionId)}`,
      { schema: zEnvelope(zGenerationList) },
    );
    return normaliserListe(reponse, zGenerationItem);
  },

  /** Scénarios d'une génération (GET /generations/:id/scenarios). */
  async listerScenarios(generationId: string): Promise<{
    items: Scenario[];
    statut: GenerationStatut;
  }> {
    const reponse = await api.get<unknown>(
      `/generations/${encodeURIComponent(generationId)}/scenarios`,
      {
        schema: zEnvelope(
          z.object({
            items: z.array(zScenario),
            statut: zGenerationStatut,
          }),
        ),
      },
    );
    const data = reponse.data as {
      items: Scenario[];
      statut: GenerationStatut;
    };
    return {
      items: data.items.map((item) => validerReponseApi(zScenario, item)) as Scenario[],
      statut: data.statut,
    };
  },

  /** Annule une génération en cours (POST /generations/:id/annuler). */
  async annuler(generationId: string): Promise<void> {
    await api.post(
      `/generations/${encodeURIComponent(generationId)}/annuler`,
      {},
      {
        schema: zEnvelope(
          z.object({ id: zUuid, statut: zGenerationStatut }),
        ),
      },
    );
  },

  /** Adopte un scénario et passe la version en édition (POST /generations/:id/select). */
  async adopterScenario(
    generationId: string,
    scenarioId: string,
  ): Promise<ScenarioSelectReponse> {
    const reponse = await api.post<ScenarioSelectReponse>(
      `/generations/${encodeURIComponent(generationId)}/select`,
      { scenarioId },
      { schema: zEnvelope(zScenarioSelectReponse) },
    );
    if (!reponse.data) {
      throw new Error('Aucune donnée retournée à l’adoption du scénario.');
    }
    return reponse.data as ScenarioSelectReponse;
  },
};

export type {
  GenerationItem,
  GenerationList,
  GenerationStatut,
  Scenario,
  ScenarioSelectReponse,
};
