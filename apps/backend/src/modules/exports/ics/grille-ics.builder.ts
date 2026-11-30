// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

/** Donnee minimale d'une séance pour l'export ICS. */
export interface SeanceIcs {
  id: string;
  creneauDebutId: string;
  jour: number; // 1=lundi … 6=samedi
  heureDebut: string; // HH:mm
  heureFin: string; // HH:mm
  dureeMinutes: number;
  nbCreneaux: number;
  matiereLibelle: string;
  salleCode: string;
  typeEnseignementLibelle?: string;
  groupeCode: string;
  departementCode: string;
  departementLibelle: string;
}

/** En-tete etablissement / semestre / version pour l'ICS. */
export interface EnteteIcs {
  etablissementCode: string;
  etablissementLibelle: string;
  semestreNumero: number;
  anneeLibelle: string;
  versionId: string;
  dateDebutSemestre: Date;
}

/**
 * Construit un fichier iCalendar (RFC 5545) pour une grille EDT publiee.
 *
 * Un VEVENT par seance, recursif hebdomadaire (RRULE FREQ=WEEKLY;COUNT=14)
 * ancre sur la premiere occurrence du jour de la semaine >= dateDebut du semestre.
 * UID stable par seance (versionId-seanceId-creneauDebutId@takt).
 *
 * @param seances - seances a exporter
 * @param entete - metadonnees d'affichage du calendrier
 * @returns Texte ICS (CRLF, UTF-8)
 */
export function construireGrilleIcs(
  seances: SeanceIcs[],
  entete: EnteteIcs,
): string {
  const dtstamp = formaterDateIcs(new Date());

  const lignes: string[] = [];
  lignes.push('BEGIN:VCALENDAR');
  lignes.push('VERSION:2.0');
  lignes.push('PRODID:-//TAKT//Calendrier EDT//FR');
  lignes.push('CALSCALE:GREGORIAN');
  lignes.push('METHOD:PUBLISH');
  lignes.push(
    `X-WR-CALNAME:${echapperTexte(
      `TAKT - ${entete.etablissementCode} - Semestre ${entete.semestreNumero} - ${entete.anneeLibelle}`,
    )}`,
  );
  lignes.push('X-WR-TIMEZONE:UTC');

  for (const seance of seances) {
    const dateDebut = premierJourOccurrence(
      seance.jour,
      entete.dateDebutSemestre,
    );
    const dtstart = new Date(dateDebut);
    const [hDebut, mDebut] = seance.heureDebut.split(':').map((n) => Number(n)) as [number, number];
    dtstart.setUTCHours(hDebut, mDebut, 0, 0);

    const dureeMinutes = seance.nbCreneaux * seance.dureeMinutes;
    const dtend = new Date(dtstart.getTime() + dureeMinutes * 60 * 1000);

    const uid = `${entete.versionId}-${seance.id}-${seance.creneauDebutId}@takt`;
    const description = [
      `Matiere: ${seance.matiereLibelle}`,
      `Salle: ${seance.salleCode}`,
      `Type: ${seance.typeEnseignementLibelle ?? 'Non renseigne'}`,
      `Groupe: ${seance.groupeCode}`,
      `Departement: ${seance.departementCode} - ${seance.departementLibelle}`,
      `Version: ${entete.versionId}`,
    ].join('\\n');

    lignes.push('BEGIN:VEVENT');
    lignes.push(`UID:${uid}`);
    lignes.push(`DTSTAMP:${dtstamp}`);
    lignes.push(`DTSTART:${formaterDateIcs(dtstart)}`);
    lignes.push(`DTEND:${formaterDateIcs(dtend)}`);
    lignes.push('RRULE:FREQ=WEEKLY;COUNT=14');
    lignes.push(`SUMMARY:${echapperTexte(seance.matiereLibelle)}`);
    lignes.push(`DESCRIPTION:${echapperTexte(description)}`);
    lignes.push(`LOCATION:${echapperTexte(seance.salleCode)}`);
    lignes.push(
      `CATEGORIES:${echapperTexte(
        seance.typeEnseignementLibelle ?? 'Enseignement',
      )}`,
    );
    lignes.push('END:VEVENT');
  }

  lignes.push('END:VCALENDAR');

  return lignes.map((l) => plierLigne(l)).join('\r\n') + '\r\n';
}

/** Formate une Date au format ICS UTC : YYYYMMDDTHHMMSSZ. */
function formaterDateIcs(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Calcule la première occurrence d'un jour de la semaine >= dateDebut.
 * jourSemaine: 1=lundi … 6=samedi (getUTCDay() retourne 0=dimanche…6=samedi).
 */
function premierJourOccurrence(jourSemaine: number, dateDebut: Date): Date {
  const d = new Date(dateDebut);
  const j = d.getUTCDay();
  let delta = jourSemaine - j;
  if (delta < 0) delta += 7;
  d.setUTCDate(d.getUTCDate() + delta);
  return d;
}

/**
 * Echappe une valeur de texte ICS (RFC 5545) : \;\,\\ et sauts de ligne.
 */
function echapperTexte(texte: string): string {
  return texte
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/**
 * Plie une ligne de contenu ICS à 75 octets UTF-8 maximum (RFC 5545).
 * Les lignes de continuation commencent par un espace.
 */
function plierLigne(ligne: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(ligne).length <= 75) return ligne;

  const parties: string[] = [];
  let reste = ligne;
  while (reste.length > 0) {
    const octets = encoder.encode(reste);
    if (octets.length <= 75) {
      parties.push(reste);
      break;
    }
    let coupe = 75;
    while (coupe > 0 && ((octets[coupe - 1] ?? 0) & 0xC0) === 0x80) {
      coupe--;
    }
    parties.push(reste.substring(0, coupe));
    reste = ' ' + reste.substring(coupe);
  }
  return parties.join('\r\n');
}