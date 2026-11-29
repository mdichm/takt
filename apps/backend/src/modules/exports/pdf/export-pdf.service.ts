// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger, Inject } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { STOCKAGE_FICHIERS, type ContenuFichier } from '../../common/di/stockage-fichiers.token';
import { CODES_ERREUR_API, ApiError } from '../../common/http/api-error';
import { ExportUrlService } from '../export-url.service';

/** Donnee minimale d'une séance pour l'export PDF. */
export interface SeanceExport {
  departementCode: string;
  departementLibelle: string;
  jour: number;
  heureDebut: string;
  heureFin: string;
  matiereLibelle: string;
  enseignantNom: string;
  salleCode: string;
  groupeCode: string;
}

/** En-tete etablissement / semestre / version pour le PDF. */
export interface EnTeteFeuille {
  etablissementCode: string;
  etablissementLibelle: string;
  semestreNumero: number;
  anneeLibelle: string;
  versionId: string;
}

/**
 * Service de génération d'export PDF de la grille EDT.
 *
 * Depends uniquement de common (Prisma, stockage) et de export-url.service.
 * Utilise Playwright/Chromium pour rendre le HTML en PDF.
 */
@Injectable()
export class ExportPdfService {
  private readonly logger = new Logger(ExportPdfService.name);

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
      select: { id: true, versionId: true, format: true, cheminFichier: true, dateGeneration: true },
    });
    if (!exportLigne) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Export introuvable');
    }
    if (exportLigne.format !== 'pdf') {
      throw new ApiError(
        CODES_ERREUR_API.BAD_REQUEST,
        400,
        `L'export ${exportId} n'est pas au format pdf`,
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

    const semestre = await this.prisma.semestre.findUnique({
      where: { id: version.semestreId },
      select: { id: true, numero: true, anneeUniversitaireId: true },
    });
    const annee = await this.prisma.anneeUniversitaire.findUnique({
      where: { id: semestre!.anneeUniversitaireId },
      select: { id: true, libelle: true },
    });

    const etablissement = await this.prisma.etablissement.findFirst({
      select: { id: true, code: true, libelle: true },
    });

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

    const entete: EnTeteFeuille = {
      etablissementCode: etablissement?.code ?? 'INCONNU',
      etablissementLibelle: etablissement?.libelle ?? 'Inconnu',
      semestreNumero: semestre?.numero ?? 0,
      anneeLibelle: annee?.libelle ?? 'Inconnue',
      versionId: version.id,
    };

    const html = this.construireHtmlGrille(seances, entete);

    const { chromium } = await import('playwright');
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle' });
      const pdfBuffer = await page.pdf({
        format: 'A4',
        landscape: true,
        margin: { top: '15mm', right: '12mm', bottom: '15mm', left: '12mm' },
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: `
          <div style="font-size: 9px; font-family: sans-serif; width: 100%; text-align: center; color: #666;">
            TAKT - Grille EDT ${entete.etablissementCode} - Semestre ${entete.semestreNumero} - ${entete.anneeLibelle}
          </div>
        `,
        footerTemplate: `
          <div style="font-size: 8px; font-family: sans-serif; width: 100%; text-align: center; color: #666;">
            Page <span class="pageNumber"></span> / <span class="totalPages"></span>
          </div>
        `,
      });

      const cheminFichier = `exports/${versionId}/${exportId}.pdf`;
      const contenu: ContenuFichier = {
        donnees: pdfBuffer as unknown as Uint8Array,
        typeMime: 'application/pdf',
      };
      await this.stockage.ecrire(cheminFichier, contenu);

      const tailleOctets = pdfBuffer.length;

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
            format: 'pdf',
            versionId,
            cheminFichier,
            tailleOctets,
            dateGeneration: maintenant.toISOString(),
          },
        },
      });

      const { url, expiresAt } = this.exportUrlService.genererUrl(exportId, maintenant);

      this.logger.log(
        `Export PDF genere : ${exportId} pour la version ${versionId} (${tailleOctets} octets)`,
      );

      return {
        url,
        expiresAt,
        tailleOctets,
        statut: 'pret',
      };
    } finally {
      await browser.close();
    }
  }

  private construireHtmlGrille(
    seances: SeanceExport[],
    entete: EnTeteFeuille,
  ): string {
    const jours = [
      'Lundi',
      'Mardi',
      'Mercredi',
      'Jeudi',
      'Vendredi',
      'Samedi',
    ];

    const parDepartement = new Map<string, { libelle: string; items: SeanceExport[] }>();
    for (const seance of seances) {
      let groupe = parDepartement.get(seance.departementCode);
      if (!groupe) {
        groupe = { libelle: seance.departementLibelle, items: [] };
        parDepartement.set(seance.departementCode, groupe);
      }
      groupe.items.push(seance);
    }

    const creneaux = new Map<string, { debut: string; fin: string }>();
    for (const seance of seances) {
      const key = `${seance.heureDebut}-${seance.heureFin}`;
      if (!creneaux.has(key)) {
        creneaux.set(key, { debut: seance.heureDebut, fin: seance.heureFin });
      }
    }
    const creneauxTrie = [...creneaux.values()].sort((a, b) => a.debut.localeCompare(b.debut));

    let html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<style>
  @page {
    size: A4 landscape;
    margin: 15mm 12mm 15mm 12mm;
    @bottom-center {
      content: "Page " counter(page) " / " counter(pages);
      font-size: 8px;
      font-family: sans-serif;
      color: #666;
    }
  }
  body { font-family: sans-serif; font-size: 10px; color: #333; }
  h1 { font-size: 16px; text-align: center; margin: 4px 0; color: #000; }
  h2 { font-size: 13px; text-align: center; margin: 6px 0 2px 0; color: #000; }
  h3 { font-size: 11px; text-align: center; margin: 8px 0 4px 0; color: #000; }
  table { border-collapse: collapse; width: 100%; margin: 8px 0; page-break-inside: auto; }
  th, td { border: 1px solid #000; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #f0f0f0; font-weight: bold; font-size: 9px; }
  td { font-size: 9px; height: 28px; }
  tr { page-break-inside: avoid; }
  .empty { height: 28px; }
  .seance-cell { font-weight: bold; }
</style>
</head>
<body>
  <h1>${entete.etablissementCode} - ${entete.etablissementLibelle}</h1>
  <h2>Semestre ${entete.semestreNumero} - ${entete.anneeLibelle}</h2>
  <h3>Version ${entete.versionId}</h3>
`;

    for (const { libelle, items } of parDepartement.values()) {
      const tries = [...items].sort((a, b) => {
        if (a.jour !== b.jour) return a.jour - b.jour;
        if (a.heureDebut !== b.heureDebut) return a.heureDebut.localeCompare(b.heureDebut);
        return a.matiereLibelle.localeCompare(b.matiereLibelle);
      });

      const seancesParCreneau = new Map<string, SeanceExport[]>();
      for (const s of tries) {
        const key = `${s.jour}-${s.heureDebut}-${s.heureFin}`;
        let liste = seancesParCreneau.get(key);
        if (!liste) {
          liste = [];
          seancesParCreneau.set(key, liste);
        }
        liste.push(s);
      }

      html += `<h3>Departement ${libelle}</h3>`;
      html += `<table>`;
      html += `<thead><tr><th>Creneau</th>`;
      for (const jour of jours) {
        html += `<th>${jour}</th>`;
      }
      html += `</tr></thead>`;
      html += `<tbody>`;

      for (const creneau of creneauxTrie) {
        html += `<tr><td><strong>${creneau.debut} - ${creneau.fin}</strong></td>`;
        for (const jour of jours) {
          const key = `${jour}-${creneau.debut}-${creneau.fin}`;
          const seancesCreneau = seancesParCreneau.get(key) ?? [];
          if (seancesCreneau.length === 0) {
            html += `<td class="empty"></td>`;
          } else {
            const lignes = seancesCreneau.map((s) => {
              return `<div class="seance-cell">${s.matiereLibelle}<br>${s.enseignantNom}<br>${s.salleCode}<br>${s.groupeCode}</div>`;
            }).join('');
            html += `<td>${lignes}</td>`;
          }
        }
        html += `</tr>`;
      }

      html += `</tbody></table>`;
    }

    html += `</body></html>`;
    return html;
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