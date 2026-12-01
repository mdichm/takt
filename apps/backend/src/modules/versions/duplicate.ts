// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
import { Injectable, Inject } from '@nestjs/common';
import { PrismaClient } from '@takt/db';
import { CODES_ERREUR_API, ApiError } from '../common/http/api-error';
import { AuditService } from '../audit/audit.service';
import { SnapshotService } from './snapshot/snapshot.service';
import { InitialisationService } from './initialisation/initialisation.service';
import { DuplicationVersion, ApercuDuplication } from '@takt/contracts';
import { PRISMA } from '../common/di/prisma.token';

@Injectable()
export class VersionDuplicateService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(SnapshotService) private readonly snapshotService: SnapshotService,
    @Inject(InitialisationService)
    private readonly initialisationService: InitialisationService,
  ) {}

  async apercu(id: string): Promise<ApercuDuplication> {
    const source = await this.prisma.version.findUnique({
      where: { id },
      select: { id: true, etat: true },
    });
    if (!source) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Version introuvable');
    }
    if (source.etat !== 'archive') {
      throw new ApiError(
        CODES_ERREUR_API.CONFLICT,
        409,
        'Seule une version archivée peut être dupliquée',
      );
    }

    const [nombreAffectations, nombreSeances, nombreVerrous, nombreContraintes, nombreSnapshots] =
      await Promise.all([
        this.prisma.affectationPedagogique.count({ where: { versionId: id } }),
        this.prisma.seance.count({ where: { versionId: id } }),
        this.prisma.verrouSeance.count({ where: { versionId: id } }),
        this.prisma.contrainte.count({ where: { versionId: id } }),
        this.prisma.snapshot.count({ where: { versionId: id } }),
      ]);

    return {
      nombreAffectations,
      nombreSeances,
      nombreVerrous,
      nombreContraintes,
      nombreSnapshots,
    };
  }

  async dupliquer(id: string, cible: DuplicationVersion, utilisateurId: string) {
    const source = await this.prisma.version.findUnique({
      where: { id },
      select: { id: true, etat: true, semestreId: true, anneeId: true },
    });
    if (!source) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Version introuvable');
    }
    if (source.etat !== 'archive') {
      throw new ApiError(
        CODES_ERREUR_API.CONFLICT,
        409,
        'Seule une version archivée peut être dupliquée',
      );
    }

    const { anneeId, semestreId } = await this.initialisationService.assurerSemestre({
      libelleAnnee: cible.libelleAnnee,
      numeroSemestre: cible.numeroSemestre,
      dateDebutAnnee: cible.dateDebutAnnee,
      dateFinAnnee: cible.dateFinAnnee,
      dateDebutSemestre: cible.dateDebutSemestre,
      dateFinSemestre: cible.dateFinSemestre,
    });

    const versionNonArchivee = await this.prisma.version.findFirst({
      where: { semestreId, etat: { not: 'archive' } },
    });
    if (versionNonArchivee) {
      throw new ApiError(
        CODES_ERREUR_API.CONFLICT,
        409,
        'Une version non archivée existe déjà sur ce semestre',
      );
    }

    const publiee = await this.prisma.version.findFirst({
      where: { semestreId, etat: 'publie' },
    });
    if (publiee) {
      throw new ApiError(
        CODES_ERREUR_API.CONFLICT,
        409,
        'Une version publiée existe déjà sur ce semestre',
      );
    }

    const copie = await this.prisma.$transaction(async (tx) => {
      const nouvelleVersion = await tx.version.create({
        data: {
          anneeId,
          semestreId,
          etat: 'initial',
          snapshotId: null,
        },
        select: {
          id: true,
          semestreId: true,
          anneeId: true,
          etat: true,
          snapshotId: true,
          datePublication: true,
          publiePar: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const affectations = await tx.affectationPedagogique.findMany({
        where: { versionId: id },
        select: {
          id: true,
          versionId: true,
          semestreId: true,
          departementId: true,
          enseignantId: true,
          matiereId: true,
          groupeId: true,
          typeEnseignementId: true,
          volumeHebdo: true,
          dureeCreneaux: true,
        },
      });
      const affectationMap = new Map<string, string>();
      for (const a of affectations) {
        const nouveau = await tx.affectationPedagogique.create({
          data: {
            versionId: nouvelleVersion.id,
            semestreId,
            departementId: a.departementId,
            enseignantId: a.enseignantId,
            matiereId: a.matiereId,
            groupeId: a.groupeId,
            typeEnseignementId: a.typeEnseignementId,
            volumeHebdo: a.volumeHebdo,
            dureeCreneaux: a.dureeCreneaux,
          },
          select: { id: true },
        });
        affectationMap.set(a.id, nouveau.id);
      }

      const seances = await tx.seance.findMany({
        where: { versionId: id },
        select: {
          id: true,
          versionId: true,
          jour: true,
          creneauDebutId: true,
          nbCreneaux: true,
          salleId: true,
          enseignantId: true,
          groupeId: true,
          matiereId: true,
          typeEnseignementId: true,
          affectationId: true,
          estVerrouillee: true,
        },
      });
      const seanceMap = new Map<string, string>();
      for (const s of seances) {
        const nouveau = await tx.seance.create({
          data: {
            versionId: nouvelleVersion.id,
            jour: s.jour,
            creneauDebutId: s.creneauDebutId,
            nbCreneaux: s.nbCreneaux,
            salleId: s.salleId,
            enseignantId: s.enseignantId,
            groupeId: s.groupeId,
            matiereId: s.matiereId,
            typeEnseignementId: s.typeEnseignementId,
            affectationId: affectationMap.get(s.affectationId!)!,
            estVerrouillee: s.estVerrouillee,
          },
          select: { id: true },
        });
        seanceMap.set(s.id, nouveau.id);
      }

      const verrous = await tx.verrouSeance.findMany({
        where: { versionId: id },
        select: { id: true, seanceId: true, utilisateurId: true, type: true, valeur: true, poids: true },
      });
      for (const v of verrous) {
        await tx.verrouSeance.create({
          data: {
            seanceId: seanceMap.get(v.seanceId!)!,
            utilisateurId: v.utilisateurId,
            type: v.type,
            valeur: v.valeur,
            poids: v.poids,
            versionId: nouvelleVersion.id,
          },
        });
      }

      const contraintes = await tx.contrainte.findMany({
        where: { versionId: id },
        select: { type: true, cibleId: true, valeur: true, poids: true, estActif: true },
      });
      if (contraintes.length > 0) {
        await tx.contrainte.createMany({
          data: contraintes.map((c) => ({
            type: c.type,
            cibleId: c.cibleId,
            valeur: c.valeur,
            poids: c.poids,
            estActif: c.estActif,
            versionId: nouvelleVersion.id,
          })),
        });
      }

      return nouvelleVersion;
    });

    await this.snapshotService.creerSnapshot(copie.id, utilisateurId);

    await this.auditService.record({
      action: 'DUPLICATION',
      utilisateurId,
      entite: 'Version',
      entiteId: copie.id,
      metadonnees: {
        sourceVersionId: id,
        cibleSemestreId: copie.semestreId,
        cibleAnneeId: copie.anneeId,
      },
    });

    return copie;
  }
}