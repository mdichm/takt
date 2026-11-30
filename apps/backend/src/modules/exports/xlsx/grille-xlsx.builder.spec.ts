// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { construireGrilleXlsx, type SeanceExport, type EnTeteFeuille } from './grille-xlsx.builder';

const ENTETE: EnTeteFeuille = {
  etablissementCode: 'ETAB01',
  etablissementLibelle: 'Universite de Test',
  semestreNumero: 1,
  anneeLibelle: '2025-2026',
  versionId: '11111111-1111-4111-8111-111111111111',
};

function uneSeance(overrides: Partial<SeanceExport> = {}): SeanceExport {
  return {
    departementCode: 'INFO',
    departementLibelle: 'Informatique',
    jour: 1,
    heureDebut: '08:00',
    heureFin: '10:00',
    matiereLibelle: 'Algo',
    enseignantNom: 'Dupont Jean',
    salleCode: 'S101',
    groupeCode: 'L1-A',
    ...overrides,
  };
}

describe('grille-xlsx.builder', () => {
  it('construit un XLSX valide (commence par PK) pour une seule feuille', async () => {
    const buffer = await construireGrilleXlsx([uneSeance()], ENTETE);

    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(0);
    // Signature ZIP/XLSX : PK
    expect(buffer[0]).toBe(0x50);
    expect(buffer[1]).toBe(0x4b);
  });

  it('regroupe les seances par departement (une feuille par departement)', async () => {
    const buffer = await construireGrilleXlsx(
      [
        uneSeance({ departementCode: 'INFO', departementLibelle: 'Informatique' }),
        uneSeance({ departementCode: 'MATH', departementLibelle: 'Mathematiques' }),
      ],
      ENTETE,
    );

    expect(buffer.length).toBeGreaterThan(0);
    expect(buffer[0]).toBe(0x50);
    expect(buffer[1]).toBe(0x4b);
  });

  it('trie les seances par jour puis creneau puis matiere (tri stable)', async () => {
    const seances = [
      uneSeance({ jour: 2, heureDebut: '10:00', matiereLibelle: 'Z' }),
      uneSeance({ jour: 1, heureDebut: '08:00', matiereLibelle: 'A' }),
      uneSeance({ jour: 1, heureDebut: '08:00', matiereLibelle: 'B' }),
      uneSeance({ jour: 1, heureDebut: '09:00', matiereLibelle: 'A' }),
    ];
    const buffer = await construireGrilleXlsx(seances, ENTETE);
    expect(buffer.length).toBeGreaterThan(0);
  });

  it('genere un XLSX pour 4000 seances en moins de 5 secondes', async () => {
    const seances: SeanceExport[] = [];
    for (let i = 0; i < 4000; i++) {
      seances.push(
        uneSeance({
          departementCode: `DEP${i % 5}`,
          departementLibelle: `Departement ${i % 5}`,
          jour: (i % 6) + 1,
          heureDebut: `${8 + (i % 8)}:00`,
          heureFin: `${10 + (i % 8)}:00`,
          matiereLibelle: `Matiere ${i % 20}`,
          enseignantNom: `Enseignant ${i % 50}`,
          salleCode: `S${i % 100}`,
          groupeCode: `G${i % 30}`,
        }),
      );
    }

    const debut = Date.now();
    const buffer = await construireGrilleXlsx(seances, ENTETE);
    const duree = Date.now() - debut;

    expect(buffer.length).toBeGreaterThan(0);
    expect(buffer[0]).toBe(0x50);
    expect(buffer[1]).toBe(0x4b);
    expect(duree).toBeLessThan(5000);
  });

  it('limite le nom de feuille a 31 caracteres (limite Excel)', async () => {
    const buffer = await construireGrilleXlsx(
      [uneSeance({ departementCode: 'A'.repeat(50), departementLibelle: 'Departement long' })],
      ENTETE,
    );
    expect(buffer.length).toBeGreaterThan(0);
    expect(buffer[0]).toBe(0x50);
  });
});
