// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger, Inject } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { STOCKAGE_FICHIERS, type ContenuFichier } from '../../common/di/stockage-fichiers.token';
import { CODES_ERREUR_API, ApiError } from '../../common/http/api-error';
import { construireGrilleXlsx, type SeanceExport, type EnTeteFeuille } from './grille-xlsx.builder';
import { ExportUrlService } from '../export-url.service';

/**
 * Service de génération d'export XLSX de la grille EDT.
 *
 * Depends uniquement de common (Prisma, stockage) et de export-url.service.
 * Pas d'import du module audit (GG-13, pas de cycle).
 */
@Injectable()
export class ExportXlsxService {
  private readonly logger = new Logger(ExportXlsxService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    // any-justify: stockage injectable par token, mockable en test
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    @Inject(STOCKAGE_FICHIERS) private readonly stockage: any,
    private readonly exportUrlService: ExportUrlService,
  ) {}

  /**
   * Genere l'export XLSX pour une version publiee.
   * Retourne l'URL pre-signee, la date d'expiration, la taille et le statut.
   */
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
    // 1. Recuperer la ligne Export existante
    const exportLigne = await this.prisma.export.findUnique({
      where: { id: exportId },
      select: { id: true, versionId: true, format: true, cheminFichier: true, dateGeneration: true },
    });
    if (!exportLigne) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Export introuvable');
    }
    if (exportLigne.format !== 'xlsx') {
      throw new ApiError(
        CODES_ERREUR_API.BAD_REQUEST,
        400,
        `L'export ${exportId} n'est pas au format xlsx`,
        { format: exportLigne.format },
      );
    }
    // 2. Verifier que la version est publiee (TE-MET-09)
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

    // 3. Recuperer les seances avec toutes les relations necessaires
    const seancesBrutes = await this.prisma.seance.findMany({
      where: { versionId },
      orderBy: [{ jour: 'asc' }, { creneauDebutId: 'asc' }],
      include: {
        creneauDebut: { select: { id: true, heureDebut: true, heureFin: true } },
        matiere: { select: { id: true, libelle: true } },
        enseignant: { select: { id: true, nom: true, prenom: true } },
        salle: { select: { id: true, code: true, libelle: true } },
        groupe: { select: { id: true, code: true, libelle: true } },
        affectation: {
          select: {
            id: true,
            departement: { select: { id: true, code: true, libelle: true } },
          },
        },
      },
    });

    // 4. Recuperer les metadonnees de l'en-tete (etablissement, semestre, annee)
    const semestre = await this.prisma.semestre.findUnique({
      where: { id: version.semestreId },
      select: { id: true, numero: true, anneeUniversitaireId: true },
    });
    const annee = await this.prisma.anneeUniversitaire.findUnique({
      where: { id: semestre!.anneeUniversitaireId },
      select: { id: true, libelle: true },
    });

    // Recuperer l'etablissement
    const etablissement = await this.prisma.etablissement.findFirst({
      select: { id: true, code: true, libelle: true },
    });

    // 5. Mapper vers SeanceExport
    const seances: SeanceExport[] = seancesBrutes.map((s) => {
      const departement = s.affectation.departement;
      return {
        departementCode: departement.code,
        departementLibelle: departement.libelle,
        jour: s.jour,
        heureDebut: s.creneauDebut.heureDebut.toISOString().substring(11, 16),
        heureFin: s.creneauDebut.heureFin.toISOString().substring(11, 16),
        matiereLibelle: s.matiere?.libelle ?? 'Non affectee',
        enseignantNom: s.enseignant
          ? `${s.enseignant.prenom} ${s.enseignant.nom}`.trim()
          : 'Non affecte',
        salleCode: s.salle?.code ?? 'Non affectee',
        groupeCode: s.groupe?.code ?? 'Non affecte',
      };
    });

    // 6. Construire le classeur XLSX
    const entete: EnTeteFeuille = {
      etablissementCode: etablissement?.code ?? 'INCONNU',
      etablissementLibelle: etablissement?.libelle ?? 'Inconnu',
      semestreNumero: semestre?.numero ?? 0,
      anneeLibelle: annee?.libelle ?? 'Inconnue',
      versionId: version.id,
    };

    const buffer = await construireGrilleXlsx(seances, entete);

    // 7. Ecrire le fichier dans le stockage
    const cheminFichier = `exports/${versionId}/${exportId}.xlsx`;
    const contenu: ContenuFichier = {
      donnees: buffer as unknown as Uint8Array,
      typeMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
    await this.stockage.ecrire(cheminFichier, contenu);

    // 8. Recuperer la taille du fichier
    const tailleOctets = buffer.length;

    // 9. Mettre a jour la ligne Export
    const maintenant = new Date();
    await this.prisma.export.update({
      where: { id: exportId },
      data: {
        cheminFichier,
        dateGeneration: maintenant,
      },
    });

    // 10. Ecrire l'audit EXPORT (GG-07) via Prisma direct (pas d'import module audit)
    await this.prisma.journalAudit.create({
      data: {
        action: 'EXPORT',
        utilisateurId: utilisateurId ?? null,
        entite: 'Export',
        entiteId: exportId,
        metadonnees: {
          format: 'xlsx',
          versionId,
          cheminFichier,
          tailleOctets,
          dateGeneration: maintenant.toISOString(),
        },
      },
    });

    // 11. Generer l'URL pre-signee 24 h
    const { url, expiresAt } = this.exportUrlService.genererUrl(exportId, maintenant);

    this.logger.log(
      `Export XLSX genere : ${exportId} pour la version ${versionId} (${tailleOctets} octets)`,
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