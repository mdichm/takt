// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
/* eslint-disable @typescript-eslint/no-explicit-any */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PrismaClient } from '@takt/db';
import { ExportIcsService } from './export-ics.service';

const EXPORT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const VERSION_ID = 'bbbbbbbb-bbbb-4bbb-4bbb-8bbb-bbbbbbbbbbbb';
const UTILISATEUR_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function creerPrismaMock(): any {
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
    },
    version: {
      findUnique: vi.fn().mockResolvedValue({
        id: VERSION_ID,
        etat: 'publie',
        semestreId: 'semestre-1',
        anneeId: 'annee-1',
      }),
    },
    seance: {
      findMany: vi.fn().mockResolvedValue([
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
      ]),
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

let prisma: any;
let stockage: any;
let exportUrlService: any;
let service: ExportIcsService;
let contenuEcrit: { chemin: string; donnees: Uint8Array; typeMime: string } | null;

beforeEach(() => {
  vi.clearAllMocks();
  contenuEcrit = null;
  prisma = creerPrismaMock();
  stockage = {
    ecrire: vi.fn().mockImplementation((_chemin: string, contenu: any) => {
      contenuEcrit = { chemin: _chemin, donnees: contenu.donnees, typeMime: contenu.typeMime };
      return Promise.resolve(undefined);
    }),
  };
  exportUrlService = {
    genererUrl: vi.fn().mockReturnValue({
      url: 'http://localhost:3000/api/v1/exports/exp-1/telechargement?token=abc',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    }),
  };
  service = new ExportIcsService(prisma, stockage, exportUrlService);
});

function nbVevents(texte: string): number {
  const matchs = texte.match(/BEGIN:VEVENT/g);
  return matchs ? matchs.length : 0;
}

function extraireRrule(texte: string): string[] {
  const lignes = texte.split('\r\n');
  return lignes.filter((l) => l.startsWith('RRULE:'));
}

function extraireDtstart(texte: string): string[] {
  const lignes = texte.split('\r\n');
  return lignes.filter((l) => l.startsWith('DTSTART:')).map((l) => l.substring(8));
}

describe('ExportIcsService (integration)', () => {
  it('genere un ICS valide avec VEVENT et RRULE COUNT=14', async () => {
    const resultat = await service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID);

    expect(resultat.statut).toBe('pret');
    expect(resultat.tailleOctets).toBeGreaterThan(0);
    expect(contenuEcrit).not.toBeNull();
    expect(contenuEcrit!.chemin).toBe(`exports/${VERSION_ID}/${EXPORT_ID}.ics`);
    expect(contenuEcrit!.typeMime).toBe('text/calendar; charset=utf-8');

    const texte = Buffer.from(contenuEcrit!.donnees).toString('utf8');

    expect(texte.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(texte.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(nbVevents(texte)).toBe(1);
    expect(extraireRrule(texte)).toEqual(['RRULE:FREQ=WEEKLY;COUNT=14']);
    expect(extraireDtstart(texte)).toContain('20240903T080000Z');
    expect(texte).toContain(`UID:${VERSION_ID}-s1-c1@takt\r\n`);
  });

  it('ecrit un audit EXPORT', async () => {
    await service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID);

    expect(prisma.journalAudit.create).toHaveBeenCalledWith({
      data: {
        action: 'EXPORT',
        utilisateurId: UTILISATEUR_ID,
        entite: 'Export',
        entiteId: EXPORT_ID,
        metadonnees: expect.objectContaining({ format: 'ics', versionId: VERSION_ID }),
      },
    });
  });

  it('rejette si la version nest pas publiee', async () => {
    prisma.version.findUnique.mockResolvedValue({
      id: VERSION_ID,
      etat: 'brouillon',
      semestreId: 'semestre-1',
      anneeId: 'annee-1',
    });
    await expect(
      service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
  });

  it('rejette si le format de l export nest pas ics', async () => {
    prisma.export.findUnique.mockResolvedValue({
      id: EXPORT_ID,
      versionId: VERSION_ID,
      format: 'xlsx',
      cheminFichier: '',
      dateGeneration: new Date(),
    });
    await expect(
      service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
  });

  it('genere un URL pre-signee', async () => {
    const resultat = await service.generer(EXPORT_ID, VERSION_ID, UTILISATEUR_ID);
    expect(resultat.url).toBeDefined();
    expect(resultat.expiresAt).toBeInstanceOf(Date);
  });
});