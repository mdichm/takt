// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PrismaClient } from '@takt/db';
import { ExportXlsxService } from './export-xlsx.service';

const EXPORT_ID = '11111111-1111-4111-8111-111111111111';
const VERSION_ID = '22222222-2222-4222-8222-222222222222';
const UTILISATEUR_ID = '33333333-3333-4333-9333-333333333333';

// any-justify: mock Prisma pour les tests
 
function creerPrismaMock(etatVersion: string = 'publie'): any {
  return {
    export: {
      findUnique: vi.fn().mockResolvedValue({
        id: EXPORT_ID,
        versionId: VERSION_ID,
        format: 'xlsx',
        cheminFichier: '',
        dateGeneration: new Date(),
      }),
      update: vi.fn().mockResolvedValue({ id: EXPORT_ID }),
      create: vi.fn().mockResolvedValue({ id: EXPORT_ID }),
    },
    version: {
      findUnique: vi.fn().mockResolvedValue({
        id: VERSION_ID,
        etat: etatVersion,
        semestreId: 'semestre-1',
        anneeId: 'annee-1',
      }),
    },
    seance: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    semestre: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'semestre-1',
        numero: 1,
        anneeUniversitaireId: 'annee-1',
      }),
    },
    anneeUniversitaire: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'annee-1',
        libelle: '2025-2026',
      }),
    },
    etablissement: {
      findFirst: vi.fn().mockResolvedValue({
        id: 'etab-1',
        code: 'ETAB',
        libelle: 'Universite Test',
      }),
    },
    journalAudit: {
      create: vi.fn().mockResolvedValue({ id: 'audit-1' }),
    },
    $transaction: vi.fn().mockImplementation(async (runnable: any) => runnable),
  } as unknown as PrismaClient;
}

// any-justify: mock stockage pour les tests
 
function creerStockageMock(): any {
  return {
    ecrire: vi.fn().mockResolvedValue(undefined),
    lire: vi.fn().mockResolvedValue({
      donnees: Buffer.from('contenu'),
      typeMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  };
}

// any-justify: mock service URL pour les tests
 
function creerExportUrlServiceMock(): any {
  return {
    genererUrl: vi.fn().mockReturnValue({
      url: 'http://localhost:3000/api/v1/exports/exp-1/telechargement?token=abc',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    }),
  };
}

describe('ExportXlsxService', () => {
  let prisma: any;
  let stockage: any;
  let exportUrlService: any;
  let service: ExportXlsxService;

  beforeEach(() => {
    prisma = creerPrismaMock();
    stockage = creerStockageMock();
    exportUrlService = creerExportUrlServiceMock();
    service = new ExportXlsxService(prisma, stockage, exportUrlService);
  });

  it('genere un export XLSX avec version publiee', async () => {
    const resultat = await service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID);

    expect(resultat.statut).toBe('pret');
    expect(resultat.url).toContain('/telechargement');
    expect(resultat.expiresAt).toBeInstanceOf(Date);
    expect(resultat.tailleOctets).toBeGreaterThan(0);
    expect(prisma.export.update).toHaveBeenCalledWith({
      where: { id: EXPORT_ID },
      data: { cheminFichier: `exports/${VERSION_ID}/${EXPORT_ID}.xlsx`, dateGeneration: expect.any(Date) },
    });
    expect(prisma.journalAudit.create).toHaveBeenCalledWith({
      data: {
        action: 'EXPORT',
        entite: 'Export',
        entiteId: EXPORT_ID,
        utilisateurId: UTILISATEUR_ID,
        metadonnees: expect.objectContaining({ format: 'xlsx', versionId: VERSION_ID }),
      },
    });
  });

  it('lance 404 si l export est introuvable', async () => {
    prisma.export.findUnique.mockResolvedValue(null);
    await expect(service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
  });

  it('lance 400 si la version n est pas publiee', async () => {
    prisma = creerPrismaMock('brouillon');
    stockage = creerStockageMock();
    exportUrlService = creerExportUrlServiceMock();
    service = new ExportXlsxService(prisma, stockage, exportUrlService);

    await expect(service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
  });

  it('calcule le statut en_cours quand aucun fichier', () => {
    expect(service.calculerStatut('', new Date())).toBe('en_cours');
  });

  it('calcule le statut pret quand fichier present et non expire', () => {
    expect(service.calculerStatut('exports/v1/e.xlsx', new Date())).toBe('pret');
  });

  it('calcule le statut expire quand fichier depasse 24 h', () => {
    const hier = new Date(Date.now() - 25 * 60 * 60 * 1000);
    expect(service.calculerStatut('exports/v1/e.xlsx', hier)).toBe('expire');
  });
});
