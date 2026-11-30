// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PrismaClient } from '@takt/db';
import { ExportIcsService } from './export-ics.service';

const EXPORT_ID = '11111111-1111-4111-8111-111111111111';
const VERSION_ID = '22222222-2222-4222-8222-222222222222';
const UTILISATEUR_ID = '33333333-3333-4333-9333-333333333333';

function creerPrismaMock(etatVersion: string = 'publie'): any {
  return {
    export: {
      findUnique: vi.fn().mockResolvedValue({
        id: EXPORT_ID,
        versionId: VERSION_ID,
        format: 'ics',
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
        dateDebut: new Date(Date.UTC(2024, 8, 2)),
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
  } as unknown as PrismaClient;
}

function creerStockageMock(): any {
  return {
    ecrire: vi.fn().mockResolvedValue(undefined),
    lire: vi.fn().mockResolvedValue({
      donnees: Buffer.from('contenu'),
      typeMime: 'text/calendar; charset=utf-8',
    }),
  };
}

function creerExportUrlServiceMock(): any {
  return {
    genererUrl: vi.fn().mockReturnValue({
      url: 'http://localhost:3000/api/v1/exports/exp-1/telechargement?token=abc',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    }),
  };
}

describe('ExportIcsService', () => {
  let prisma: any;
  let stockage: any;
  let exportUrlService: any;
  let service: ExportIcsService;

let contenuEcrit: { donnees: Uint8Array; typeMime: string } | null = null;

  beforeEach(() => {
    vi.clearAllMocks();

    contenuEcrit = null;
    prisma = creerPrismaMock();
    stockage = {
      ecrire: vi.fn().mockImplementation((_chemin: string, contenu: any) => {
        contenuEcrit = { donnees: contenu.donnees, typeMime: contenu.typeMime };
        return Promise.resolve(undefined);
      }),
    };
    exportUrlService = creerExportUrlServiceMock();
    service = new ExportIcsService(prisma, stockage, exportUrlService);
  });

  it('genere un export ICS avec version publiee', async () => {
    (prisma.seance.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        id: 's1',
        creneauDebutId: 'c1',
        jour: 2,
        creneauDebut: {
          id: 'c1',
          heureDebut: new Date(Date.UTC(2024, 8, 3, 8, 0, 0)),
          heureFin: new Date(Date.UTC(2024, 8, 3, 9, 0, 0)),
          dureeMinutes: 60,
        },
        matiere: { id: 'm1', libelle: 'Mathematiques' },
        salle: { id: 'salle1', code: 'S101', libelle: 'Salle 101' },
        groupe: { id: 'g1', code: 'L1A', libelle: 'L1 A' },
        typeEnseignement: { id: 't1', code: 'CM', libelle: 'Cours Magistral' },
        affectation: {
          id: 'a1',
          departement: { id: 'd1', code: 'DEP01', libelle: 'Informatique' },
        },
      },
    ]);

    const resultat = await service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID);

    expect(resultat.statut).toBe('pret');
    expect(resultat.url).toContain('/telechargement');
    expect(resultat.expiresAt).toBeInstanceOf(Date);
    expect(resultat.tailleOctets).toBeGreaterThan(0);
    expect(prisma.export.update).toHaveBeenCalledWith({
      where: { id: EXPORT_ID },
      data: {
        cheminFichier: `exports/${VERSION_ID}/${EXPORT_ID}.ics`,
        dateGeneration: expect.any(Date),
      },
    });
    expect(prisma.journalAudit.create).toHaveBeenCalledWith({
      data: {
        action: 'EXPORT',
        entite: 'Export',
        entiteId: EXPORT_ID,
        utilisateurId: UTILISATEUR_ID,
        metadonnees: expect.objectContaining({ format: 'ics', versionId: VERSION_ID }),
      },
    });
    expect(stockage.ecrire).toHaveBeenCalledWith(
      `exports/${VERSION_ID}/${EXPORT_ID}.ics`,
      expect.objectContaining({ typeMime: 'text/calendar; charset=utf-8' }),
    );
    // Le contenu ICS est un buffer UTF-8 valide
    expect(contenuEcrit).not.toBeNull();
    const texte = Buffer.from(contenuEcrit!.donnees).toString('utf8');
    expect(texte.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(texte).toContain('RRULE:FREQ=WEEKLY;COUNT=14');
    expect(texte.endsWith('END:VCALENDAR\r\n')).toBe(true);
    // Toutes les lignes de contenu se terminent par CRLF (sauf la derniere vide)
    const lignes = texte.split('\r\n');
    expect(lignes.slice(0, -1).every((l) => l.length > 0)).toBe(true);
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
    service = new ExportIcsService(prisma, stockage, exportUrlService);

    await expect(service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
  });

  it('lance 400 si le format de l export n est pas ics', async () => {
    prisma.export.findUnique.mockResolvedValue({
      id: EXPORT_ID,
      versionId: VERSION_ID,
      format: 'xlsx',
      cheminFichier: '',
      dateGeneration: new Date(),
    });
    await expect(service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
  });

  it('calcule le statut en_cours quand aucun fichier', () => {
    expect(service.calculerStatut('', new Date())).toBe('en_cours');
  });

  it('calcule le statut pret quand fichier present et non expire', () => {
    expect(service.calculerStatut('exports/v1/e.ics', new Date())).toBe('pret');
  });

  it('calcule le statut expire quand fichier depasse 24 h', () => {
    const hier = new Date(Date.now() - 25 * 60 * 60 * 1000);
    expect(service.calculerStatut('exports/v1/e.ics', hier)).toBe('expire');
  });
});