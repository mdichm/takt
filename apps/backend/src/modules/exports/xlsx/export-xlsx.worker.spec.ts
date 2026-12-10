// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ExportXlsxWorker } from './export-xlsx.worker';

const EXPORT_ID = '11111111-1111-4111-8111-111111111111';
const VERSION_ID = '22222222-2222-4222-8222-222222222222';

// any-justify: mock service pour les tests
 
function creerExportXlsxServiceMock(): any {
  return {
    generer: vi.fn().mockResolvedValue({
      url: 'http://localhost:3000/api/v1/exports/exp-1/telechargement?token=abc',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      tailleOctets: 12345,
      statut: 'pret',
    }),
  };
}

// any-justify: mock pg-boss pour les tests
 
function creerPgBossMock(): any {
  const enregistrerWorker = vi.fn().mockResolvedValue(undefined);
  return {
    enregistrerWorker,
    envoyer: vi.fn().mockResolvedValue('job-123'),
    creerFile: vi.fn().mockResolvedValue(undefined),
    estPret: true,
    // Exposer l'enregistrement pour le test
    __enregistrerWorker: enregistrerWorker,
  };
}

describe('ExportXlsxWorker (pg-boss v12)', () => {
  // any-justify: mock pg-boss dans les tests unitaires
  let pgBoss: any;
  // any-justify: mock service dans les tests unitaires
  let exportXlsxService: any;
  let worker: ExportXlsxWorker;

  beforeEach(() => {
    vi.clearAllMocks();
    pgBoss = creerPgBossMock();
    exportXlsxService = creerExportXlsxServiceMock();
    worker = new ExportXlsxWorker(
      // any-justify: mock Prisma dans les tests unitaires
       
      {} as any, // prisma
      // any-justify: mock stockage dans les tests unitaires
       
      {} as any, // stockage
      pgBoss,
      exportXlsxService,
    );
  });

  it('demarre le worker et enregistre un gestionnaire sur export.xlsx', async () => {
    await worker.onModuleInit();

    expect(pgBoss.enregistrerWorker).toHaveBeenCalledWith(
      'export.xlsx',
      expect.any(Function),
    );
  });

  it('traite un job export.xlsx et appelle generer', async () => {
    await worker.onModuleInit();

    const gestionnaire = pgBoss.__enregistrerWorker.mock.calls[0][1];
    const job = {
      id: 'job-1',
      data: { exportId: EXPORT_ID, versionId: VERSION_ID, utilisateurId: 'user-1' },
    };

    await gestionnaire([job]);

    expect(exportXlsxService.generer).toHaveBeenCalledWith(EXPORT_ID, VERSION_ID, 'user-1');
  });

  it('traite plusieurs jobs dans un seul appel (pg-boss v12 tableau)', async () => {
    await worker.onModuleInit();

    const gestionnaire = pgBoss.__enregistrerWorker.mock.calls[0][1];
    const jobs = [
      { id: 'job-1', data: { exportId: EXPORT_ID, versionId: VERSION_ID } },
      { id: 'job-2', data: { exportId: 'exp-2', versionId: VERSION_ID } },
    ];

    await gestionnaire(jobs);

    expect(exportXlsxService.generer).toHaveBeenCalledTimes(2);
    expect(exportXlsxService.generer).toHaveBeenNthCalledWith(1, EXPORT_ID, VERSION_ID, null);
    expect(exportXlsxService.generer).toHaveBeenNthCalledWith(2, 'exp-2', VERSION_ID, null);
  });

  it('ne plante pas si pg-boss est indisponible', async () => {
    const workerSansBoss = new ExportXlsxWorker(
      // any-justify: mock Prisma dans les tests unitaires
       
      {} as any,
      // any-justify: mock stockage dans les tests unitaires
       
      {} as any,
      { enregistrerWorker: vi.fn().mockResolvedValue(undefined) } as any,
      exportXlsxService,
    );
    await expect(workerSansBoss.onModuleInit()).resolves.toBeUndefined();
  });

  it('gère les erreurs de job sans lever', async () => {
    await worker.onModuleInit();

    const gestionnaire = pgBoss.__enregistrerWorker.mock.calls[0][1];
    exportXlsxService.generer.mockRejectedValueOnce(new Error('boom'));

    const job = {
      id: 'job-1',
      data: { exportId: EXPORT_ID, versionId: VERSION_ID },
    };

    // Ne doit pas lever d'exception
    await expect(gestionnaire([job])).resolves.toBeUndefined();
  });
});
