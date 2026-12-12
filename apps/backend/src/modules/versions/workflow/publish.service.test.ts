// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PrismaClient } from '@takt/db';
import { CODES_ERREUR_API } from '../../common/http/api-error';
import { AuditService } from '../../audit/audit.service';
import { type IExportPublication } from '../../common/di/export-publication.token';
import { type INotificationPublication } from '../../common/di/notification-publication.token';
import { PublishService } from './publish';

const UTILISATEUR_ID = '11111111-1111-4111-8111-111111111111';
const VERSION_ID = '88888888-8888-8888-8888-888888888888';
const SEMESTRE_ID = '22222222-2222-2222-2222-222222222222';
const ANNEE_ID = '33333333-3333-3333-3333-333333333333';

function versionGarde(etat: string) {
  return { id: VERSION_ID, etat, semestreId: SEMESTRE_ID, anneeId: ANNEE_ID };
}

function creerPrismaMock() {
  const update = vi.fn();
  return {
    version: { findUnique: vi.fn(), update },
    $transaction: vi.fn(
      // any-justify: mock du client transactionnel Prisma, typage dynamique
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (callback: any) => {
      const tx = { version: { update }, export: { create: vi.fn(), createMany: vi.fn() } };
      return callback(tx);
    }),
  } as unknown as PrismaClient;
}

function creerExportPublicationMock(): IExportPublication {
  return {
    creerDemandesExport: vi.fn().mockResolvedValue({
      exportIds: ['exp-xlsx', 'exp-pdf', 'exp-ics'],
    }),
    enfilerJobsExport: vi.fn().mockResolvedValue({ jobIds: ['job-xlsx', 'job-pdf', 'job-ics'] }),
  } as unknown as IExportPublication;
}

function creerNotificationPublicationMock(): INotificationPublication {
  return {
    publier: vi.fn().mockResolvedValue({ notificationIds: ['notif-1', 'notif-2', 'notif-3'] }),
  } as unknown as INotificationPublication;
}

function creerService(prisma: ReturnType<typeof creerPrismaMock>) {
  const auditService = { record: vi.fn().mockResolvedValue({}) } as unknown as AuditService;
  const exportPublication = creerExportPublicationMock();
  const notificationPublication = creerNotificationPublicationMock();
  return {
    service: new PublishService(prisma, auditService, exportPublication, notificationPublication),
    auditService,
    exportPublication,
    notificationPublication,
  };
}

describe('PublishService (TAKT-L10-01)', () => {
  let prisma: ReturnType<typeof creerPrismaMock>;
  let service: PublishService;
  let auditService: AuditService;
  let exportPublication: IExportPublication;
  let notificationPublication: INotificationPublication;

  beforeEach(() => {
    prisma = creerPrismaMock();
    ({ service, auditService, exportPublication, notificationPublication } = creerService(prisma));
  });

  /*──────────────────────────────────────────────────────────────────────────
    Gardes
  ───────────────────────────────────────────────────────────────────────────*/

  it('publie une version valide et retourne le contrat VersionItem (9 champs)', async () => {
    (prisma.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(
      versionGarde('valide'),
    );
    const updateResult = {
      id: VERSION_ID,
      semestreId: SEMESTRE_ID,
      anneeId: ANNEE_ID,
      etat: 'publie',
      snapshotId: null,
      datePublication: new Date(),
      publiePar: UTILISATEUR_ID,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    (prisma.$transaction as ReturnType<typeof vi.fn>).mockImplementation(
      // any-justify: mock du client transactionnel Prisma, typage dynamique
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (callback: any) => {
        const tx = { version: { update: vi.fn().mockResolvedValue(updateResult) }, export: { create: vi.fn(), createMany: vi.fn() } };
        return callback(tx);
      },
    );

    const resultat = await service.publishVersion(VERSION_ID, UTILISATEUR_ID, 'gest');

    expect(resultat.etat).toBe('publie');
    expect(resultat.datePublication).toBeDefined();
    expect(resultat.publiePar).toBe(UTILISATEUR_ID);
    expect(resultat.anneeId).toBe(ANNEE_ID);
    expect(resultat.createdAt).toBeDefined();
    expect(resultat.updatedAt).toBeDefined();
  });

  it('refuse une version inexistante (404)', async () => {
    (prisma.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(
      service.publishVersion(VERSION_ID, UTILISATEUR_ID, 'gest'),
    ).rejects.toMatchObject({ code: CODES_ERREUR_API.NOT_FOUND });
  });

  it('refuse depuis un état ≠ valide (409)', async () => {
    (prisma.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(
      versionGarde('brouillon'),
    );
    await expect(
      service.publishVersion(VERSION_ID, UTILISATEUR_ID, 'gest'),
    ).rejects.toMatchObject({ code: CODES_ERREUR_API.CONFLICT });
  });

  it('refuse une version déjà publiée (409)', async () => {
    (prisma.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(
      versionGarde('publie'),
    );
    await expect(
      service.publishVersion(VERSION_ID, UTILISATEUR_ID, 'gest'),
    ).rejects.toMatchObject({ code: CODES_ERREUR_API.CONFLICT });
  });

  it('refuse un rôle ≠ gest (403)', async () => {
    (prisma.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(
      versionGarde('valide'),
    );
    await expect(
      service.publishVersion(VERSION_ID, UTILISATEUR_ID, 'admin'),
    ).rejects.toMatchObject({ code: CODES_ERREUR_API.FORBIDDEN });
  });

  /*──────────────────────────────────────────────────────────────────────────
    Atomicité : transaction (version + exports)
  ───────────────────────────────────────────────────────────────────────────*/

  it('passe la version et les 3 exports dans une même transaction', async () => {
    (prisma.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(
      versionGarde('valide'),
    );
    const txUpdate = vi.fn().mockResolvedValue({
      id: VERSION_ID,
      semestreId: SEMESTRE_ID,
      anneeId: ANNEE_ID,
      etat: 'publie',
      snapshotId: null,
      datePublication: new Date(),
      publiePar: UTILISATEUR_ID,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    (prisma.$transaction as ReturnType<typeof vi.fn>).mockImplementation(
      // any-justify: mock du client transactionnel Prisma, typage dynamique
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (callback: any) => {
        const tx = { version: { update: txUpdate }, export: { create: vi.fn(), createMany: vi.fn() } };
        return callback(tx);
      },
    );

    await service.publishVersion(VERSION_ID, UTILISATEUR_ID, 'gest');

    expect(txUpdate).toHaveBeenCalledWith({
      where: { id: VERSION_ID },
      data: {
        etat: 'publie',
        datePublication: expect.any(Date),
        publiePar: UTILISATEUR_ID,
      },
      select: expect.objectContaining({
        id: true, semestreId: true, anneeId: true, etat: true,
        snapshotId: true, datePublication: true, publiePar: true,
        createdAt: true, updatedAt: true,
      }),
    });
    expect(exportPublication.creerDemandesExport).toHaveBeenCalledWith(
      expect.anything(),
      VERSION_ID,
      ['xlsx', 'pdf', 'ics'],
    );
  });

  /*──────────────────────────────────────────────────────────────────────────
    Effets de bord : exports, notifications, audit
  ───────────────────────────────────────────────────────────────────────────*/

  it('enfile les 3 jobs d’export après la transaction', async () => {
    (prisma.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(
      versionGarde('valide'),
    );
    (prisma.$transaction as ReturnType<typeof vi.fn>).mockImplementation(
      // any-justify: mock du client transactionnel Prisma, typage dynamique
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (callback: any) => {
        const tx = {
          version: {
            update: vi.fn().mockResolvedValue({
              id: VERSION_ID, semestreId: SEMESTRE_ID, anneeId: ANNEE_ID,
              etat: 'publie', snapshotId: null, datePublication: new Date(),
              publiePar: UTILISATEUR_ID, createdAt: new Date(), updatedAt: new Date(),
            }),
          },
          export: { create: vi.fn(), createMany: vi.fn() },
        };
        return callback(tx);
      },
    );

    await service.publishVersion(VERSION_ID, UTILISATEUR_ID, 'gest');

    expect(exportPublication.enfilerJobsExport).toHaveBeenCalledWith(
      ['exp-xlsx', 'exp-pdf', 'exp-ics'],
      ['xlsx', 'pdf', 'ics'],
      VERSION_ID,
    );
  });

  it('diffuse les notifications + SSE', async () => {
    (prisma.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(
      versionGarde('valide'),
    );
    (prisma.$transaction as ReturnType<typeof vi.fn>).mockImplementation(
      // any-justify: mock du client transactionnel Prisma, typage dynamique
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (callback: any) => {
        const tx = {
          version: {
            update: vi.fn().mockResolvedValue({
              id: VERSION_ID, semestreId: SEMESTRE_ID, anneeId: ANNEE_ID,
              etat: 'publie', snapshotId: null, datePublication: new Date(),
              publiePar: UTILISATEUR_ID, createdAt: new Date(), updatedAt: new Date(),
            }),
          },
          export: { create: vi.fn(), createMany: vi.fn() },
        };
        return callback(tx);
      },
    );

    await service.publishVersion(VERSION_ID, UTILISATEUR_ID, 'gest');

    expect(notificationPublication.publier).toHaveBeenCalledWith(
      VERSION_ID,
      UTILISATEUR_ID,
      SEMESTRE_ID,
      ANNEE_ID,
      expect.any(Date),
    );
  });

  it('écrit l’audit PUBLICATION avec métadonnées riches', async () => {
    (prisma.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(
      versionGarde('valide'),
    );
    (prisma.$transaction as ReturnType<typeof vi.fn>).mockImplementation(
      // any-justify: mock du client transactionnel Prisma, typage dynamique
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (callback: any) => {
        const tx = {
          version: {
            update: vi.fn().mockResolvedValue({
              id: VERSION_ID, semestreId: SEMESTRE_ID, anneeId: ANNEE_ID,
              etat: 'publie', snapshotId: null, datePublication: new Date(),
              publiePar: UTILISATEUR_ID, createdAt: new Date(), updatedAt: new Date(),
            }),
          },
          export: { create: vi.fn(), createMany: vi.fn() },
        };
        return callback(tx);
      },
    );

    await service.publishVersion(VERSION_ID, UTILISATEUR_ID, 'gest');

    expect(auditService.record).toHaveBeenCalledWith({
      action: 'PUBLICATION',
      utilisateurId: UTILISATEUR_ID,
      entite: 'Version',
      entiteId: VERSION_ID,
      metadonnees: {
        action: 'publier',
        etatSource: 'valide',
        etatCible: 'publie',
        role: 'gest',
        exportIds: ['exp-xlsx', 'exp-pdf', 'exp-ics'],
        jobIds: ['job-xlsx', 'job-pdf', 'job-ics'],
        semestreId: SEMESTRE_ID,
        anneeId: ANNEE_ID,
        datePublication: expect.any(String),
      },
    });
  });
});