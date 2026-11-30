// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger, Inject } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { STOCKAGE_FICHIERS, type ContenuFichier } from '../../common/di/stockage-fichiers.token';
import { CODES_ERREUR_API, ApiError } from '../../common/http/api-error';
import { ExportUrlService } from '../export-url.service';
import {
  construireGrilleIcs,
  type SeanceIcs,
  type EnteteIcs,
} from './grille-ics.builder';

/**
 * Service de génération d'export calendrier (.ics) pour intégration personnelle.
 *
 * Depends uniquement de common (Prisma, stockage) et de export-url.service.
 * Genere un fichier iCalendar (RFC 5545) avec des VEVENT recursifs
 * hebdomadaires (14 semaines) par seance de la version publiee.
 */
@Injectable()
export class ExportIcsService {
  private readonly logger = new Logger(ExportIcsService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    // any-justify: stockage injectable par token, mockable en test
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Inject(STOCKAGE_FICHIERS) private readonly stockage: any,
    private readonly exportUrlService: ExportUrlService,
  ) {}

  async generer(
    exportId: string,
    versionId: string,
    utilisateurId: string | null,
  ): Promise<{
    url: string;
    expiresAt: Date;
    tailleOctets: number;
    statut: string;
  }> {
    const exportLigne = await this.prisma.export.findUnique({
      where: { id: exportId },
      select: {
        id: true,
        versionId: true,
        format: true,
        cheminFichier: true,
        dateGeneration: true,
      },
    });
    if (!exportLigne) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Export introuvable');
    }
    if (exportLigne.format !== 'ics') {
      throw new ApiError(
        CODES_ERREUR_API.BAD_REQUEST,
        400,
        `L'export ${exportId} n'est pas au format ics`,
        { format: exportLigne.format },
      );
    }

    const version = await this.prisma.version.findUnique({
      where: { id: versionId },
      select: { id: true, etat: true, semestreId: true, anneeId: true },
    });
    if (!version) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Version introuvable');
    }
    if (version.etat !== 'publie') {
      throw new ApiError(
        CODES_ERREUR_API.BAD_REQUEST,
        400,
        `La version ${versionId} n'est pas publiee (etat: ${version.etat})`,
        { versionId, etat: version.etat },
      );
    }

    const seancesBrutes = await this.prisma.seance.findMany({
      where: { versionId },
      orderBy: [{ jour: 'asc' }, { creneauDebutId: 'asc' }],
      include: {
        creneauDebut: {
          select: { id: true, heureDebut: true, heureFin: true, dureeMinutes: true },
        },
        matiere: { select: { id: true, libelle: true } },
        salle: { select: { id: true, code: true, libelle: true } },
        groupe: { select: { id: true, code: true, libelle: true } },
        typeEnseignement: { select: { id: true, code: true, libelle: true } },
        affectation: {
          select: {
            id: true,
            departement: { select: { id: true, code: true, libelle: true } },
          },
        },
      },
    });

    const semestre = await this.prisma.semestre.findUnique({
      where: { id: version.semestreId },
      select: { id: true, numero: true, anneeUniversitaireId: true, dateDebut: true },
    });
    const annee = await this.prisma.anneeUniversitaire.findUnique({
      where: { id: semestre!.anneeUniversitaireId },
      select: { id: true, libelle: true },
    });
    const etablissement = await this.prisma.etablissement.findFirst({
      select: { id: true, code: true, libelle: true },
    });

    const seances: SeanceIcs[] = seancesBrutes.map((s) => {
      const departement = s.affectation.departement;
      return {
        id: s.id,
        creneauDebutId: s.creneauDebutId,
        jour: s.jour,
        heureDebut: s.creneauDebut.heureDebut.toISOString().substring(11, 16),
        heureFin: s.creneauDebut.heureFin.toISOString().substring(11, 16),
        dureeMinutes: s.creneauDebut.dureeMinutes,
        nbCreneaux: s.nbCreneaux,
        matiereLibelle: s.matiere?.libelle ?? 'Non affectee',
        salleCode: s.salle?.code ?? 'Non affectee',
        typeEnseignementLibelle: s.typeEnseignement?.libelle ?? 'Non renseigne',
        groupeCode: s.groupe?.code ?? 'Non affecte',
        departementCode: departement.code,
        departementLibelle: departement.libelle,
      };
    });

    const entete: EnteteIcs = {
      etablissementCode: etablissement?.code ?? 'INCONNU',
      etablissementLibelle: etablissement?.libelle ?? 'Inconnu',
      semestreNumero: semestre?.numero ?? 0,
      anneeLibelle: annee?.libelle ?? 'Inconnue',
      versionId: version.id,
      dateDebutSemestre: semestre?.dateDebut ?? new Date(),
    };

    const ics = construireGrilleIcs(seances, entete);
    const buffer = Buffer.from(ics, 'utf8');

    const cheminFichier = `exports/${versionId}/${exportId}.ics`;
    const contenu: ContenuFichier = {
      donnees: buffer as unknown as Uint8Array,
      typeMime: 'text/calendar; charset=utf-8',
    };
    await this.stockage.ecrire(cheminFichier, contenu);

    const tailleOctets = buffer.length;
    const maintenant = new Date();
    await this.prisma.export.update({
      where: { id: exportId },
      data: {
        cheminFichier,
        dateGeneration: maintenant,
      },
    });

    await this.prisma.journalAudit.create({
      data: {
        action: 'EXPORT',
        utilisateurId: utilisateurId ?? null,
        entite: 'Export',
        entiteId: exportId,
        metadonnees: {
          format: 'ics',
          versionId,
          cheminFichier,
          tailleOctets,
          dateGeneration: maintenant.toISOString(),
          nbSeances: seances.length,
        },
      },
    });

    const { url, expiresAt } = this.exportUrlService.genererUrl(exportId, maintenant);

    this.logger.log(
      `Export ICS genere : ${exportId} pour la version ${versionId} (${tailleOctets} octets, ${seances.length} seances)`,
    );

    return {
      url,
      expiresAt,
      tailleOctets,
      statut: 'pret',
    };
  }

  /**
   * Calcule le statut d'un export a partir de sa ligne Prisma.
   * Pas de persistence du statut : derive a la volee.
   */
  calculerStatut(
    cheminFichier: string,
    dateGeneration: Date,
  ): 'en_cours' | 'pret' | 'expire' {
    if (!cheminFichier || cheminFichier.length === 0) {
      return 'en_cours';
    }
    const expiree = new Date(dateGeneration.getTime() + 24 * 60 * 60 * 1000) < new Date();
    return expiree ? 'expire' : 'pret';
  }
}