// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@takt/db';
import { GenerationWorkerService } from './generation-worker.service';
import type { SnapshotService } from '../../versions/snapshot/snapshot.service';
import type { DerivedFileService } from '../derived-file/derived-file.service';

const UUID_GENERATION = '11111111-1111-1111-1111-111111111111';
const UUID_VERSION = '22222222-2222-2222-2222-222222222222';
const UUID_SNAPSHOT = '33333333-3333-3333-3333-333333333333';
const UUID_UTILISATEUR = '44444444-4444-4444-4444-444444444444';

function creerService() {
  const prisma = {
    generation: {
      findUnique: vi.fn(async () => ({
        id: UUID_GENERATION,
        statut: 'EN_COURS',
        version: { id: UUID_VERSION, etat: 'brouillon', semestreId: 'semestre-1' },
      })),
      update: vi.fn(async () => ({})),
    },
    version: { update: vi.fn(async () => ({})) },
    scenario: { create: vi.fn(async () => ({ id: 'scenario-1' })) },
    $transaction: vi.fn(async (operations: unknown[]) => operations),
  };
  const snapshotService = {
    creerSnapshot: vi.fn(async () => ({ id: UUID_SNAPSHOT })),
  };
  const derivedFileService = {
    construireEtEcrire: vi.fn(async () => ({
      snapshotId: UUID_SNAPSHOT,
      versionId: UUID_VERSION,
      generationId: UUID_GENERATION,
      chemin: `derived/${UUID_SNAPSHOT}.json`,
      checksum: 'a'.repeat(64),
      tailleOctets: 100,
    })),
  };
  const solveur = {
    solve: vi.fn(async () => [
      {
        score: 100,
        subScores: {
          coverage: 100,
          timeslotRespect: 100,
          roomRespect: 100,
          teacherRespect: 100,
          continuity: 100,
          loadBalance: 100,
        },
        placements: [],
      },
    ]),
  };
  const auditService = { record: vi.fn(async () => ({})) };
  const preconditionsService = {
    checkGenerationPreconditions: vi.fn(async () => ({
      satisfaites: true,
      violations: [],
      avertissements: [],
    })),
  };
  const eventsHub = { publier: vi.fn() };
  const service = new GenerationWorkerService(
    prisma as unknown as PrismaClient,
    auditService as never,
    solveur as never,
    derivedFileService as unknown as DerivedFileService,
    preconditionsService as never,
    eventsHub as never,
    snapshotService as unknown as SnapshotService,
  );

  return { service, prisma, snapshotService, derivedFileService };
}

describe('GenerationWorkerService — première génération', () => {
  it('crée un snapshot réel puis propage son identifiant à la génération', async () => {
    const { service, prisma, snapshotService, derivedFileService } = creerService();

    await service.executer(UUID_GENERATION, UUID_UTILISATEUR);

    expect(snapshotService.creerSnapshot).toHaveBeenCalledWith(
      UUID_VERSION,
      UUID_UTILISATEUR,
    );
    expect(derivedFileService.construireEtEcrire).toHaveBeenCalledWith(
      UUID_VERSION,
      expect.objectContaining({ generationId: UUID_GENERATION }),
    );
    expect(prisma.generation.update).toHaveBeenCalledWith({
      where: { id: UUID_GENERATION },
      data: { snapshotId: UUID_SNAPSHOT },
    });
    expect('snapshot' in prisma).toBe(false);
  });
});
