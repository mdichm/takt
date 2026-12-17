// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from 'vitest';
import { traiterLotGeneration } from './boss-queue.service';
import type { GenerationJobData } from '../../common/di/boss.token';

const UUID_GENERATION_1 = '11111111-1111-1111-1111-111111111111';
const UUID_GENERATION_2 = '22222222-2222-2222-2222-222222222222';
const UUID_UTILISATEUR = '33333333-3333-3333-3333-333333333333';

describe('traiterLotGeneration', () => {
  it('traite chaque job du lot pg-boss v12', async () => {
    const executer = vi.fn(async () => undefined);
    const donnees1: GenerationJobData = {
      generationId: UUID_GENERATION_1,
      versionId: '44444444-4444-4444-4444-444444444444',
      demandeurId: UUID_UTILISATEUR,
    };
    const donnees2: GenerationJobData = {
      generationId: UUID_GENERATION_2,
      versionId: '55555555-5555-5555-5555-555555555555',
      demandeurId: UUID_UTILISATEUR,
    };

    await traiterLotGeneration(
      [
        { id: 'job-1', data: donnees1 },
        { id: 'job-2', data: donnees2 },
      ],
      { executer },
    );

    expect(executer).toHaveBeenCalledTimes(2);
    expect(executer).toHaveBeenNthCalledWith(1, UUID_GENERATION_1, UUID_UTILISATEUR);
    expect(executer).toHaveBeenNthCalledWith(2, UUID_GENERATION_2, UUID_UTILISATEUR);
  });
});
