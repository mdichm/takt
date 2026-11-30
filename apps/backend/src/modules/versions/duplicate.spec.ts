// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PrismaClient } from '@takt/db';
import { CODES_ERREUR_API } from '../common/http/api-error';
import { AuditService } from '../audit/audit.service';
import { SnapshotService } from './snapshot/snapshot.service';
import { InitialisationService } from './initialisation/initialisation.service';
import { VersionDuplicateService } from './duplicate';
import type { DuplicationVersion } from '@takt/contracts';

const UTILISATEUR_ID = '11111111-1111-4111-4111-111111111111';
const SOURCE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CIBLE_SEMESTRE_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CIBLE_ANNEE_ID = 'cccccccc-cccc-4cccc-8cccc-cccccccccccc';
const NOUVELLE_VERSION_ID = 'dddddddd-dddd-4dddd-8dddd-dddddddddddd';

const CIBLE: DuplicationVersion = {
  libelleAnnee: '2026-2027',
  numeroSemestre: 2,
  dateDebutAnnee: '2026-09-01',
  dateFinAnnee: '2027-08-31',
  dateDebutSemestre: '2027-02-01',
  dateFinSemestre: '2027-07-31',
};

function creerPrismaMock() {
  return {
    version: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    affectationPedagogique: {
      count: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    seance: {
      count: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    verrouSeance: {
      count: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    contrainte: {
      count: vi.fn(),
      findMany: vi.fn(),
      createMany: vi.fn(),
    },
    snapshot: {
      count: vi.fn(),
    },
    $transaction: vi.fn(async (cb: (tx: PrismaClient) => unknown) => cb(prismaMock)),
  } as unknown as PrismaClient;
}

const prismaMock = creerPrismaMock();

function creerService() {
  const auditService = {
    record: vi.fn().mockResolvedValue({}),
  } as unknown as AuditService;

  const snapshotService = {
    creerSnapshot: vi.fn().mockResolvedValue({}),
  } as unknown as SnapshotService;

  const initialisationService = {
    assurerSemestre: vi.fn().mockResolvedValue({
      anneeId: CIBLE_ANNEE_ID,
      semestreId: CIBLE_SEMESTRE_ID,
    }),
  } as unknown as InitialisationService;

  return {
    service: new VersionDuplicateService(prismaMock, auditService, snapshotService, initialisationService),
    auditService,
    snapshotService,
    initialisationService,
  };
}

describe('VersionDuplicateService', () => {
  let service: ReturnType<typeof creerService>['service'];
  let auditService: ReturnType<typeof creerService>['auditService'];
  let snapshotService: ReturnType<typeof creerService>['snapshotService'];
  let initialisationService: ReturnType<typeof creerService>['initialisationService'];

  beforeEach(() => {
    vi.clearAllMocks();
    ({ service, auditService, snapshotService, initialisationService } = creerService());
  });

  describe('apercu', () => {
    it('retourne le volume à dupliquer pour une version archivée', async () => {
      (prismaMock.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ id: SOURCE_ID, etat: 'archive' });
      (prismaMock.affectationPedagogique.count as ReturnType<typeof vi.fn>).mockResolvedValue(3);
      (prismaMock.seance.count as ReturnType<typeof vi.fn>).mockResolvedValue(12);
      (prismaMock.verrouSeance.count as ReturnType<typeof vi.fn>).mockResolvedValue(1);
      (prismaMock.contrainte.count as ReturnType<typeof vi.fn>).mockResolvedValue(4);
      (prismaMock.snapshot.count as ReturnType<typeof vi.fn>).mockResolvedValue(2);

      const resultat = await service.apercu(SOURCE_ID);

      expect(resultat).toEqual({
        nombreAffectations: 3,
        nombreSeances: 12,
        nombreVerrous: 1,
        nombreContraintes: 4,
        nombreSnapshots: 2,
      });
      expect(prismaMock.version.findUnique).toHaveBeenCalledWith({
        where: { id: SOURCE_ID },
        select: { id: true, etat: true },
      });
    });

    it('rejette 404 si la version n’existe pas', async () => {
      (prismaMock.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(service.apercu('inexistant')).rejects.toMatchObject({
        code: CODES_ERREUR_API.NOT_FOUND,
      });
    });

    it('rejette 409 si la version n’est pas archivée', async () => {
      (prismaMock.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ id: SOURCE_ID, etat: 'brouillon' });

      await expect(service.apercu(SOURCE_ID)).rejects.toMatchObject({
        code: CODES_ERREUR_API.CONFLICT,
      });
    });
  });

  describe('dupliquer', () => {
    const copieAttendue = {
      id: NOUVELLE_VERSION_ID,
      semestreId: CIBLE_SEMESTRE_ID,
      anneeId: CIBLE_ANNEE_ID,
      etat: 'initial',
      snapshotId: null,
      datePublication: null,
      publiePar: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    beforeEach(() => {
      (prismaMock.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: SOURCE_ID,
        etat: 'archive',
        semestreId: 'old-semestre-id',
        anneeId: 'old-annee-id',
      });
      (prismaMock.version.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      (prismaMock.affectationPedagogique.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      (prismaMock.seance.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      (prismaMock.verrouSeance.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      (prismaMock.contrainte.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      (prismaMock.$transaction as ReturnType<typeof vi.fn>).mockImplementation((cb: (tx: PrismaClient) => unknown) => cb(prismaMock));
      (prismaMock.version.create as ReturnType<typeof vi.fn>).mockResolvedValue(copieAttendue);
    });

    it('crée une version initial dans le semestre cible', async () => {
      const resultat = await service.dupliquer(SOURCE_ID, CIBLE, UTILISATEUR_ID);

      expect(initialisationService.assurerSemestre).toHaveBeenCalledWith(CIBLE);
      expect(prismaMock.version.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            semestreId: CIBLE_SEMESTRE_ID,
            anneeId: CIBLE_ANNEE_ID,
            etat: 'initial',
            snapshotId: null,
          }),
        }),
      );
      expect(resultat).toBe(copieAttendue);
    });

    it('rejette 404 si la version source n’existe pas', async () => {
      (prismaMock.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      await expect(service.dupliquer(SOURCE_ID, CIBLE, UTILISATEUR_ID)).rejects.toMatchObject({
        code: CODES_ERREUR_API.NOT_FOUND,
      });
    });

    it('rejette 409 si la version source n’est pas archivée', async () => {
      (prismaMock.version.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: SOURCE_ID,
        etat: 'brouillon',
      });

      await expect(service.dupliquer(SOURCE_ID, CIBLE, UTILISATEUR_ID)).rejects.toMatchObject({
        code: CODES_ERREUR_API.CONFLICT,
      });
    });

    it('rejette 409 si une version non archivée existe déjà sur le semestre cible', async () => {
      (prismaMock.version.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({ id: 'autre-version' });

      await expect(service.dupliquer(SOURCE_ID, CIBLE, UTILISATEUR_ID)).rejects.toMatchObject({
        code: CODES_ERREUR_API.CONFLICT,
      });
    });

    it('réaffecte les affectations, séances et verrous vers la nouvelle version', async () => {
      const affectationOldId = 'aff-old';
      const affectationNewId = 'aff-new';
      const seanceOldId = 'seance-old';
      const seanceNewId = 'seance-new';

      (prismaMock.affectationPedagogique.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
        {
          id: affectationOldId,
          versionId: SOURCE_ID,
          semestreId: 'old-semestre',
          departementId: 'dep-1',
          enseignantId: 'ens-1',
          matiereId: 'mat-1',
          groupeId: 'grp-1',
          typeEnseignementId: null,
          volumeHebdo: 3,
          dureeCreneaux: 90,
        },
      ]);
      (prismaMock.affectationPedagogique.create as ReturnType<typeof vi.fn>).mockResolvedValue({ id: affectationNewId });

      (prismaMock.seance.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
        {
          id: seanceOldId,
          versionId: SOURCE_ID,
          jour: 1,
          creneauDebutId: 'creneau-1',
          nbCreneaux: 2,
          salleId: 'salle-1',
          enseignantId: 'ens-1',
          groupeId: 'grp-1',
          matiereId: 'mat-1',
          typeEnseignementId: null,
          affectationId: affectationOldId,
          estVerrouillee: false,
        },
      ]);
      (prismaMock.seance.create as ReturnType<typeof vi.fn>).mockResolvedValue({ id: seanceNewId });

      (prismaMock.verrouSeance.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
        {
          id: 'verrou-1',
          seanceId: seanceOldId,
          utilisateurId: UTILISATEUR_ID,
          type: 'BLOCAGE',
          valeur: 'creneau-1',
          poids: 100,
        },
      ]);

      (prismaMock.contrainte.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([]);

      await service.dupliquer(SOURCE_ID, CIBLE, UTILISATEUR_ID);

      expect(prismaMock.affectationPedagogique.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            versionId: NOUVELLE_VERSION_ID,
            semestreId: CIBLE_SEMESTRE_ID,
            departementId: 'dep-1',
            enseignantId: 'ens-1',
            matiereId: 'mat-1',
            groupeId: 'grp-1',
            volumeHebdo: 3,
            dureeCreneaux: 90,
          }),
        }),
      );
      expect(prismaMock.seance.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            versionId: NOUVELLE_VERSION_ID,
            jour: 1,
            affectationId: affectationNewId,
          }),
        }),
      );
      expect(prismaMock.verrouSeance.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            seanceId: seanceNewId,
            versionId: NOUVELLE_VERSION_ID,
            utilisateurId: UTILISATEUR_ID,
          }),
        }),
      );
    });

    it('construit un snapshot après la copie et journalise l’audit DUPLICATION', async () => {
      (prismaMock.snapshot.count as ReturnType<typeof vi.fn>).mockResolvedValue(0);

      await service.dupliquer(SOURCE_ID, CIBLE, UTILISATEUR_ID);

      expect(snapshotService.creerSnapshot).toHaveBeenCalledWith(NOUVELLE_VERSION_ID, UTILISATEUR_ID);
      expect(auditService.record).toHaveBeenCalledWith({
        action: 'DUPLICATION',
        utilisateurId: UTILISATEUR_ID,
        entite: 'Version',
        entiteId: NOUVELLE_VERSION_ID,
        metadonnees: {
          sourceVersionId: SOURCE_ID,
          cibleSemestreId: CIBLE_SEMESTRE_ID,
          cibleAnneeId: CIBLE_ANNEE_ID,
        },
      });
    });
  });
});