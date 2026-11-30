// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import {
  construireGrilleIcs,
  type SeanceIcs,
  type EnteteIcs,
} from './grille-ics.builder';

const SEANCE: SeanceIcs = {
  id: 's1',
  creneauDebutId: 'c1',
  jour: 2, // mardi
  heureDebut: '08:00',
  heureFin: '09:00',
  dureeMinutes: 60,
  nbCreneaux: 1,
  matiereLibelle: 'Mathématiques',
  salleCode: 'S101',
  typeEnseignementLibelle: 'CM',
  groupeCode: 'L1A',
  departementCode: 'DEP01',
  departementLibelle: 'Informatique',
};

const ENTETE: EnteteIcs = {
  etablissementCode: 'ETAB',
  etablissementLibelle: 'Universite Test',
  semestreNumero: 1,
  anneeLibelle: '2025-2026',
  versionId: 'v1',
  // Lundi 2 septembre 2024
  dateDebutSemestre: new Date(Date.UTC(2024, 8, 2)),
};

function uneSeance(overrides: Partial<SeanceIcs> = {}): SeanceIcs {
  return { ...SEANCE, ...overrides };
}

describe('construireGrilleIcs', () => {
  it('genere un enveloppe VCALENDAR valide', () => {
    const ics = construireGrilleIcs([uneSeance()], ENTETE);

    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('VERSION:2.0\r\n');
    expect(ics).toContain('PRODID:-//TAKT//Calendrier EDT//FR\r\n');
    expect(ics).toContain('CALSCALE:GREGORIAN\r\n');
    expect(ics).toContain('METHOD:PUBLISH\r\n');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    // Toutes les lignes se terminent par CRLF
    expect(ics.split('\r\n').slice(0, -1).every((l) => l.length > 0)).toBe(true);
  });

  it('genere un VEVENT par seance', () => {
    const ics = construireGrilleIcs([uneSeance(), uneSeance({ id: 's2' })], ENTETE);

    const vevents = ics.match(/BEGIN:VEVENT/g);
    expect(vevents).toHaveLength(2);
    const ends = ics.match(/END:VEVENT/g);
    expect(ends).toHaveLength(2);
  });

  it('positionne DTSTART au premier jour de la semaine >= dateDebut semestre', () => {
    // Semestre commence lundi 2 sept 2024. Seance le mardi => DTSTART = mardi 3 sept 2024.
    const ics = construireGrilleIcs([uneSeance()], ENTETE);

    expect(ics).toContain('DTSTART:20240903T080000Z\r\n');
    expect(ics).toContain('DTEND:20240903T090000Z\r\n');
  });

  it('ancre DTSTART sur le jour meme si le semestre commence ce jour', () => {
    const enteteMardi: EnteteIcs = {
      ...ENTETE,
      dateDebutSemestre: new Date(Date.UTC(2024, 8, 3)), // mardi 3 sept 2024
    };
    const ics = construireGrilleIcs([uneSeance()], enteteMardi);

    expect(ics).toContain('DTSTART:20240903T080000Z\r\n');
  });

  it('applique une recurrence hebdomadaire sur 14 semaines', () => {
    const ics = construireGrilleIcs([uneSeance()], ENTETE);

    expect(ics).toContain('RRULE:FREQ=WEEKLY;COUNT=14\r\n');
  });

  it('genere un UID stable et unique par seance', () => {
    const ics = construireGrilleIcs([uneSeance()], ENTETE);

    expect(ics).toContain('UID:v1-s1-c1@takt\r\n');
  });

  it('genere un UID different pour une autre version', () => {
    const icsA = construireGrilleIcs([uneSeance()], { ...ENTETE, versionId: 'vA' });
    const icsB = construireGrilleIcs([uneSeance()], { ...ENTETE, versionId: 'vB' });

    expect(icsA).toContain('UID:vA-s1-c1@takt\r\n');
    expect(icsB).toContain('UID:vB-s1-c1@takt\r\n');
    expect(icsA).not.toContain('UID:vB-s1-c1@takt\r\n');
  });

  it('echappe les caracteres speciaux dans DESCRIPTION et SUMMARY', () => {
    const ics = construireGrilleIcs(
      [uneSeance({ matiereLibelle: 'Math; et, Physique' })],
      ENTETE,
    );

    expect(ics).toContain('SUMMARY:Math\\; et\\, Physique\r\n');
    expect(ics).toContain('DESCRIPTION:Matiere: Math\\; et\\, Physique');
  });

  it('plie les lignes trop longues a 75 octets', () => {
    const descriptionLongue = 'A'.repeat(200);
    const ics = construireGrilleIcs(
      [uneSeance({ matiereLibelle: descriptionLongue })],
      ENTETE,
    );

    const lignes = ics.split('\r\n');
    // Aucune ligne (hors CRLF) ne doit depasser 75 octets UTF-8
    const encoder = new TextEncoder();
    for (const ligne of lignes) {
      expect(encoder.encode(ligne).length).toBeLessThanOrEqual(75);
    }
    // Les lignes de continuation commencent par un espace
    const lignesContinuation = lignes.filter((l) => l.startsWith(' '));
    expect(lignesContinuation.length).toBeGreaterThan(0);
  });

  it('genere un DTSTAMP au format UTC', () => {
    const ics = construireGrilleIcs([uneSeance()], ENTETE);

    expect(ics).toMatch(/DTSTAMP:\d{8}T\d{6}Z\r\n/);
  });

  it('genere un fichier vide (sans VEVENT) quand aucune seance', () => {
    const ics = construireGrilleIcs([], ENTETE);

    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('END:VCALENDAR\r\n');
    expect(ics).not.toContain('BEGIN:VEVENT');
  });
});