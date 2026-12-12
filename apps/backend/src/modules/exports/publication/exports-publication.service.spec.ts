// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PrismaClient } from '@takt/db';
import { PgBossService } from '../../common/queue/pg-boss.service';
import { type IExportPublication } from '../../common/di/export-publication.token';
import { ExportsPublicationService } from './exports-publication.service';
import { QUEUE_EXPORT_ICS, QUEUE_EXPORT_PDF, QUEUE_EXPORT_XLSX, FORMATS_EXPORT } from '../queues';

const VERSION_ID = '88888888-8888-8888-8888-888888888888';

function creerTxMock() {
  const create = vi.fn().mockImplementation(
    // any-justify: mock de Prisma tx.export.create, reçoit { data, select }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (args: any) => ({
      id: `exp-${args.data.format}`,
      ...args.data,
    }),
  );
  return {
    version: { update: vi.fn() },
    export: { create },
  } as unknown as PrismaClient;
}

function creerPgBossServiceMock() {
  return {
    envoyer: vi.fn().mockResolvedValue('job-123'),
    estPret: true,
    initialiser: vi.fn().mockResolvedValue(undefined),
    arreter: vi.fn().mockResolvedValue(undefined),
  } as unknown as PgBossService;
}

describe('ExportsPublicationService (TAKT-L10-01)', () => {
  let prisma: ReturnType<typeof creerTxMock>;
  let pgBossService: ReturnType<typeof creerPgBossServiceMock>;
  let service: ExportsPublicationService;

  beforeEach(() => {
    prisma = creerTxMock();
    pgBossService = creerPgBossServiceMock();
    service = new ExportsPublicationService(
      // any-justify: mock PrismaClient dans les tests unitaires, pas de typage strict nécessaire
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      prisma as any,
      pgBossService,
    );
  });

  it('crée 3 lignes Export dans la transaction', async () => {
    const { exportIds } = await service.creerDemandesExport(
      prisma,
      VERSION_ID,
      FORMATS_EXPORT,
    );

    expect(exportIds).toEqual(['exp-xlsx', 'exp-pdf', 'exp-ics']);
    expect(prisma.export.create).toHaveBeenCalledTimes(3);
    expect(prisma.export.create).toHaveBeenCalledWith({
      data: { versionId: VERSION_ID, format: 'xlsx', cheminFichier: '' },
      select: { id: true },
    });
  });

  it('enfile 3 jobs pg-boss (xlsx, pdf, ics) avec le versionId réel', async () => {
    const { jobIds } = await service.enfilerJobsExport(
      ['exp-xlsx', 'exp-pdf', 'exp-ics'],
      FORMATS_EXPORT,
      VERSION_ID,
    );

    expect(jobIds).toEqual(['job-123', 'job-123', 'job-123']);
    expect(pgBossService.envoyer).toHaveBeenCalledWith(
      QUEUE_EXPORT_XLSX,
      expect.objectContaining({ format: 'xlsx', versionId: VERSION_ID }),
    );
    expect(pgBossService.envoyer).toHaveBeenCalledWith(
      QUEUE_EXPORT_PDF,
      expect.objectContaining({ format: 'pdf', versionId: VERSION_ID }),
    );
    expect(pgBossService.envoyer).toHaveBeenCalledWith(
      QUEUE_EXPORT_ICS,
      expect.objectContaining({ format: 'ics', versionId: VERSION_ID }),
    );
  });

  it('implémente IExportPublication', () => {
    const serviceToken: IExportPublication = service;
    expect(typeof serviceToken.creerDemandesExport).toBe('function');
    expect(typeof serviceToken.enfilerJobsExport).toBe('function');
  });
});
