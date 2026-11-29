// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Workbook } from 'exceljs';

/** Donnee minimale d'une séance pour l'export XLSX. */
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

/** En-tete etablissement / semestre / version pour une feuille. */
export interface EnTeteFeuille {
  etablissementCode: string;
  etablissementLibelle: string;
  semestreNumero: number;
  anneeLibelle: string;
  versionId: string;
}

/**
 * Construit un classeur XLSX (noir et blanc) d'une grille EDT publiee.
 *
 * Une feuille par departement. Colonnes :
 *   Jour | Créneau | Matière | Enseignant | Salle | Groupe
 *
 * - Pas de couleur (N&B)
 * - Tri stable : jour asc → créneau asc → matière asc
 * - En-têtes : etablissement, semestre, version
 *
 * @param seances - séances triées ou non (le builder trie)
 * @param entete - métadonnées d'affichage de la feuille
 * @returns Buffer du fichier XLSX
 */
export async function construireGrilleXlsx(
  seances: SeanceExport[],
  entete: EnTeteFeuille,
): Promise<Buffer> {
  const workbook = new Workbook();
  workbook.creator = 'TAKT';
  workbook.lastModifiedBy = 'TAKT';
  workbook.created = new Date();
  workbook.modified = new Date();

  // Regroupement par departement (code -> libelle)
  const parDepartement = new Map<string, { libelle: string; items: SeanceExport[] }>();
  for (const seance of seances) {
    let groupe = parDepartement.get(seance.departementCode);
    if (!groupe) {
      groupe = { libelle: seance.departementLibelle, items: [] };
      parDepartement.set(seance.departementCode, groupe);
    }
    groupe.items.push(seance);
  }

  const jours = [
    'Lundi',
    'Mardi',
    'Mercredi',
    'Jeudi',
    'Vendredi',
    'Samedi',
  ];

  for (const [codeDepartement, { libelle, items }] of parDepartement) {
    // Tri stable : jour asc → créneau asc (heureDebut) → matière asc
    const tries = [...items].sort((a, b) => {
      if (a.jour !== b.jour) return a.jour - b.jour;
      if (a.heureDebut !== b.heureDebut) return a.heureDebut.localeCompare(b.heureDebut);
      return a.matiereLibelle.localeCompare(b.matiereLibelle);
    });

    const feuille = workbook.addWorksheet(codeDepartement.substring(0, 31));
    // Largeurs de colonnes
    feuille.columns = [
      { header: 'Jour', key: 'jour', width: 12 },
      { header: 'Créneau', key: 'creneau', width: 20 },
      { header: 'Matière', key: 'matiere', width: 30 },
      { header: 'Enseignant', key: 'enseignant', width: 30 },
      { header: 'Salle', key: 'salle', width: 15 },
      { header: 'Groupe', key: 'groupe', width: 15 },
    ];

    // Style N&B : pas de couleur de fond, police noire
    // any-justify: cellule ExcelJS typage dynamique, pas de typage statique disponible
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const styleCellule = (cellule: any) => {
      cellule.font = { name: 'Calibri', size: 11, color: { argb: 'FF000000' } };
      cellule.border = {
        top: { style: 'thin', color: { argb: 'FF000000' } },
        bottom: { style: 'thin', color: { argb: 'FF000000' } },
        left: { style: 'thin', color: { argb: 'FF000000' } },
        right: { style: 'thin', color: { argb: 'FF000000' } },
      };
      cellule.alignment = { wrapText: true, vertical: 'middle', horizontal: 'left' };
    };

    // Ligne titre : etablissement
    const ligneEtablissement = feuille.addRow([
      `${entete.etablissementCode} - ${entete.etablissementLibelle}`,
      '',
      '',
      '',
      '',
      '',
    ]);
    ligneEtablissement.eachCell((cellule) => {
      cellule.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF000000' } };
    });
    feuille.mergeCells(`A1:F1`);

    // Ligne titre : semestre / annee
    const ligneSemestre = feuille.addRow([
      `Semestre ${entete.semestreNumero} - ${entete.anneeLibelle}`,
      '',
      '',
      '',
      '',
      '',
    ]);
    ligneSemestre.eachCell((cellule) => {
      cellule.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF000000' } };
    });
    feuille.mergeCells(`A2:F2`);

    // Ligne titre : version / departement
    const ligneVersion = feuille.addRow([
      `Version ${entete.versionId} - Departement ${libelle}`,
      '',
      '',
      '',
      '',
      '',
    ]);
    ligneVersion.eachCell((cellule) => {
      cellule.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF000000' } };
    });
    feuille.mergeCells(`A3:F3`);
    // Ligne vide de separation
    feuille.addRow([]);

    // Ligne d'entêtes de colonnes (ligne 5)
    const ligneEntetes = feuille.addRow([
      'Jour',
      'Créneau',
      'Matière',
      'Enseignant',
      'Salle',
      'Groupe',
    ]);
    ligneEntetes.eachCell((cellule) => {
      cellule.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF000000' } };
      cellule.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFFFFF' },
        bgColor: { argb: 'FF000000' },
      };
      styleCellule(cellule);
    });

    // Données (à partir de la ligne 6)
    for (const seance of tries) {
      const ligne = feuille.addRow([
        jours[seance.jour - 1] ?? `Jour ${seance.jour}`,
        `${seance.heureDebut} - ${seance.heureFin}`,
        seance.matiereLibelle,
        seance.enseignantNom,
        seance.salleCode,
        seance.groupeCode,
      ]);
      ligne.eachCell((cellule) => {
        styleCellule(cellule);
      });
    }

    // Largeur auto pour les colonnes texte
    feuille.getColumn('jour').width = 12;
    feuille.getColumn('creneau').width = 22;
    feuille.getColumn('matiere').width = 32;
    feuille.getColumn('enseignant').width = 32;
    feuille.getColumn('salle').width = 16;
    feuille.getColumn('groupe').width = 16;
  }

  // any-justify: writeBuffer est sur workbook.xlsx dans ExcelJS 4.4.0
  return (await workbook.xlsx.writeBuffer()) as unknown as Buffer;
}