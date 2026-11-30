// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ExportPdfWorker } from './export-pdf.worker';

const EXPORT_ID = '11111111-1111-4111-8111-111111111111';
const VERSION_ID = '22222222-2222-4222-8222-222222222222';

function creerExportPdfServiceMock(): any {
  return {
    generer: vi.fn().mockResolvedValue({
      url: 'http://localhost:3000/api/v1/exports/exp-1/telechargement?token=abc',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      tailleOctets: 12345,
      statut: 'pret',
    }),
  };
}

function creerBossMock(): any {
  const work = vi.fn();
  return {
    work,
    send: vi.fn().mockResolvedValue('job-123'),
    createQueue: vi.fn().mockResolvedValue(undefined),
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    __work: work,
  };
}

describe('ExportPdfWorker (pg-boss v12)', () => {
  // any-justify: mock pg-boss dans les tests unitaires
  let boss: any;
  // any-justify: mock service dans les tests unitaires
  let exportPdfService: any;
  let worker: ExportPdfWorker;

  beforeEach(() => {
    vi.clearAllMocks();
    boss = creerBossMock();
    exportPdfService = creerExportPdfServiceMock();
    worker = new ExportPdfWorker(
      // any-justify: mock Prisma dans les tests unitaires
      
      {} as any, // prisma
      // any-justify: mock stockage dans les tests unitaires
      
      {} as any, // stockage
      boss,
      exportPdfService,
    );
  });

  it('demarre le worker et enregistre un gestionnaire sur export.pdf', async () => {
    await worker.onModuleInit();

    expect(boss.work).toHaveBeenCalledWith('export.pdf', expect.any(Function));
  });

  it('traite un job export.pdf et appelle generer', async () => {
    await worker.onModuleInit();

    const gestionnaire = boss.__work.mock.calls[0][1];
    const job = {
      id: 'job-1',
      data: { exportId: EXPORT_ID, versionId: VERSION_ID, utilisateurId: 'user-1' },
    };

    await gestionnaire([job]);

    expect(exportPdfService.generer).toHaveBeenCalledWith(EXPORT_ID, VERSION_ID, 'user-1');
  });

  it('traite plusieurs jobs dans un seul appel (pg-boss v12 tableau)', async () => {
    await worker.onModuleInit();

    const gestionnaire = boss.__work.mock.calls[0][1];
    const jobs = [
      { id: 'job-1', data: { exportId: EXPORT_ID, versionId: VERSION_ID } },
      { id: 'job-2', data: { exportId: 'exp-2', versionId: VERSION_ID } },
    ];

    await gestionnaire(jobs);

    expect(exportPdfService.generer).toHaveBeenCalledTimes(2);
    expect(exportPdfService.generer).toHaveBeenNthCalledWith(1, EXPORT_ID, VERSION_ID, null);
    expect(exportPdfService.generer).toHaveBeenNthCalledWith(2, 'exp-2', VERSION_ID, null);
  });

  it('ne plante pas si pg-boss est indisponible', async () => {
    const workerSansBoss = new ExportPdfWorker(
      // any-justify: mock Prisma dans les tests unitaires
      
      {} as any,
      // any-justify: mock stockage dans les tests unitaires
      
      {} as any,
      null,
      exportPdfService,
    );
    await expect(workerSansBoss.onModuleInit()).resolves.toBeUndefined();
  });

  it('gere les erreurs de job sans lever', async () => {
    await worker.onModuleInit();

    const gestionnaire = boss.__work.mock.calls[0][1];
    exportPdfService.generer.mockRejectedValueOnce(new Error('boom'));

    const job = {
      id: 'job-1',
      data: { exportId: EXPORT_ID, versionId: VERSION_ID },
    };

    // Ne doit pas lever d'exception
    await expect(gestionnaire([job])).resolves.toBeUndefined();
  });
});