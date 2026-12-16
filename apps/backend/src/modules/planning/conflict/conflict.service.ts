// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable, Logger } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { CODES_ERREUR_API, ApiError } from '../../common/http/api-error';

/**
 * Types locaux (miroir de @takt/conflict-engine) pour éviter l'import ESM
 * depuis ce module backend CommonJS. Le moteur est invoqué à l'exécution par
 * import dynamique `await import('@takt/conflict-engine')`.
 */

export type TypeConflitLocal =
  | 'ENSEIGNANT'
  | 'GROUPE'
  | 'SALLE'
  | 'CAPACITE'
  | 'EQUIPEMENT'
  | 'COMPATIBILITE'
  | 'INDISPONIBILITE'
  | 'PAUSE'
  | 'REGLE_PEDAGOGIQUE'
  | 'VERROU'
  | 'COVOITURAGE'
  | 'VOEU'
  | 'DONNEE_MANQUANTE';

export type SeveriteConflitLocal = 'BLOQUANT' | 'AVERTISSEMENT' | 'INFORMATION';

export interface ConflitLocal {
  type: TypeConflitLocal;
  severite: SeveriteConflitLocal;
  message: string;
  details: Record<string, unknown>;
}

interface SeanceAAAnalyserLocal {
  id: string;
  versionId: string;
  jour: Date;
  creneauDebutId: string;
  nbCreneaux?: number;
  salleId?: string;
  enseignantId?: string;
  groupeId?: string;
  activite?: string;
}

interface ContexteConflitsLocal {
  seancesConcurrentes: Array<{
    id: string;
    jour: Date;
    creneauDebutId: string;
    nbCreneaux: number;
    salleId?: string;
    enseignantId?: string;
    groupeId?: string;
  }>;
  salle?: {
    id: string;
    capacite: number;
    typeSalleId?: string;
    equipements: string[];
  };
  groupe?: { id: string; effectif?: number };
  enseignant?: { id: string; indisponibilites?: Date[] };
  contraintesIndisponibilite: string[];
  verrous: Array<{
    id: string;
    seanceId?: string;
    type: 'CRENEAU' | 'SALLE' | 'ENSEIGNANT' | 'ACTIVITE';
    valeur: string;
    poids: number;
  }>;
  reglesPedagogiques: Array<{
    id: string;
    libelle: string;
    severite: SeveriteConflitLocal;
    estRespectee: boolean;
    details?: Record<string, unknown>;
  }>;
  pauses: Array<{ nom: string; creneaux: string[] }>;
  creneauxOrdonnees: string[];
  pasDeTempsMinutes?: number;
  margeCapacite?: number;
  typesSalleCompatibles?: Record<string, string[]>;
  voeux?: { creneauxIndesirables: string[] };
  covoiturage?: { actif: boolean; compatible: boolean };
}

interface ConflictDetectParams {
  versionId: string;
  jour: number;
  creneauDebutId: string;
  nbCreneaux: number;
  salleId?: string | null;
  enseignantId?: string | null;
  groupeId?: string | null;
  typeEnseignementId?: string | null;
  seanceIdExclude?: string;
}

export interface ConflitDetectResult {
  conflits: ConflitLocal[];
  bloquant: boolean;
}
/** Convertit un numéro de jour (1=lundi…6=samedi) en Date pour le moteur. */
function jourToDate(jour: number): Date {
  const ref = new Date(Date.UTC(2026, 0, 5)); // lundi 2026-01-05
  ref.setUTCDate(ref.getUTCDate() + (jour - 1));
  return ref;
}

@Injectable()
export class ConflictService {
  private readonly logger = new Logger(ConflictService.name);

  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient) {}

  /**
   * Détecte les conflits d'une séance projetée sur une version.
   * Retourne la liste complète des conflits et un indicateur `bloquant`.
   * Un conflit `BLOQUANT` interdit l'écriture de la séance (HTTP 409).
   */
  async detecterConflits(
    params: ConflictDetectParams,
  ): Promise<ConflitDetectResult> {
    const {
      versionId,
      jour,
      creneauDebutId,
      nbCreneaux,
      salleId,
      enseignantId,
      groupeId,
      typeEnseignementId,
      seanceIdExclude,
    } = params;

    const jourNum = Number(jour);
    if (!Number.isInteger(jourNum) || jourNum < 1 || jourNum > 6) {
      throw new ApiError(
        CODES_ERREUR_API.BAD_REQUEST,
        400,
        'Le jour doit être compris entre 1 et 6',
        { champ: 'jour' },
      );
    }
    if (!Number.isInteger(nbCreneaux) || nbCreneaux < 1) {
      throw new ApiError(
        CODES_ERREUR_API.BAD_REQUEST,
        400,
        'Le nombre de créneaux doit être supérieur à 0',
        { champ: 'nbCreneaux' },
      );
    }

    // La version doit exister : une version inconnue vaut 404, jamais 500.
    const version = await this.prisma.version.findUnique({
      where: { id: versionId },
      select: { id: true },
    });
    if (!version) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Version introuvable');
    }

    const jourDate = jourToDate(jourNum);

    // Séances concurrentes (même version, même jour, hors soi-même en mise à jour).
    const concurrentes = await this.prisma.seance.findMany({
      where: {
        versionId,
        jour: jourNum,
        ...(seanceIdExclude ? { id: { not: seanceIdExclude } } : {}),
      },
      select: {
        id: true,
        jour: true,
        creneauDebutId: true,
        nbCreneaux: true,
        salleId: true,
        enseignantId: true,
        groupeId: true,
      },
    });

    const seancesConcurrentes = concurrentes.map((s) => ({
      id: s.id,
      jour: jourToDate(s.jour),
      creneauDebutId: s.creneauDebutId,
      nbCreneaux: s.nbCreneaux,
      salleId: s.salleId ?? undefined,
      enseignantId: s.enseignantId ?? undefined,
      groupeId: s.groupeId ?? undefined,
    }));

    // Salle avec capacités et équipements.
    let salle: ContexteConflitsLocal['salle'];
    if (salleId) {
      const s = await this.prisma.salle.findUnique({
        where: { id: salleId },
        select: {
          id: true,
          capacite: true,
          typeSalleId: true,
          salleEquipements: {
            select: { equipement: { select: { code: true } } },
          },
        },
      });
      if (s) {
        salle = {
          id: s.id,
          capacite: s.capacite,
          typeSalleId: s.typeSalleId ?? undefined,
          equipements: s.salleEquipements.map((e) => e.equipement.code),
        };
      }
    }

    // Groupe : pas de champ effectif sur Groupe → pas de contrôle capacité.
    let groupe: ContexteConflitsLocal['groupe'];
    if (groupeId) {
      const g = await this.prisma.groupe.findUnique({
        where: { id: groupeId },
        select: { id: true },
      });
      if (g) {
        groupe = { id: g.id, effectif: undefined };
      }
    }

    // Enseignant.
    let enseignant: ContexteConflitsLocal['enseignant'];
    if (enseignantId) {
      const e = await this.prisma.enseignant.findUnique({
        where: { id: enseignantId },
        select: { id: true },
      });
      if (e) {
        enseignant = { id: e.id, indisponibilites: undefined };
      }
    }

    // Contraintes d'indisponibilité actives sur la version.
    const contraintes = await this.prisma.contrainte.findMany({
      where: { versionId, type: 'INDISPONIBILITE' },
      select: { id: true },
    });

    // Créneaux ordonnés (triés par jour puis ordre) pour le calcul de chevauchement.
    const tousCreneaux = await this.prisma.creneau.findMany({
      orderBy: [{ jour: 'asc' }, { ordre: 'asc' }],
      select: { id: true },
    });
    const creneauxOrdonnees = tousCreneaux.map((c) => c.id);

    // Verrous de séance actifs sur la version (TAKT-L06-08).
    const verrous: ContexteConflitsLocal['verrous'] = (
      await this.prisma.verrouSeance.findMany({
        where: { versionId },
        select: { id: true, seanceId: true, type: true, valeur: true, poids: true },
      })
    ).map((v) => ({
      id: v.id,
      seanceId: v.seanceId ?? undefined,
      type: v.type,
      valeur: v.valeur,
      poids: v.poids,
    }));

    const seance: SeanceAAAnalyserLocal = {
      id: seanceIdExclude ?? `nouvelle-${creneauDebutId}`,
      versionId,
      jour: jourDate,
      creneauDebutId,
      nbCreneaux,
      salleId: salleId ?? undefined,
      enseignantId: enseignantId ?? undefined,
      groupeId: groupeId ?? undefined,
      activite: typeEnseignementId ?? undefined,
    };

    const contexte: ContexteConflitsLocal = {
      seancesConcurrentes,
      salle,
      groupe,
      enseignant,
      contraintesIndisponibilite: contraintes.map((c) => c.id),
      verrous,
      reglesPedagogiques: [],
      pauses: [],
      creneauxOrdonnees,
      margeCapacite: 1.1,
    };

    // Import dynamique du moteur de conflits (package ESM, backend CommonJS).
    // En cas d'indisponibilité du moteur, on dégrade sans bloquer la séance.
    let conflits: ConflitLocal[] = [];
    try {
      const engine = await import('@takt/conflict-engine');
      conflits = engine.detectConflicts(seance, contexte);
    } catch (err) {
      this.logger.error('Impossible d\'exécuter le moteur de conflits', err as Error);
    }

    return {
      conflits,
      bloquant: conflits.some((c) => c.severite === 'BLOQUANT'),
    };
  }

  /**
   * Liste les conflits de toutes les séances d'une version.
   *
   * Utilisé quand la projection d'une séance (jour, créneau, nombre de
   * créneaux) n'est pas fournie : la lecture porte alors sur l'ensemble de la
   * version. Une version sans séance ne produit aucun conflit.
   */
  async listerConflitsVersion(versionId: string): Promise<ConflitDetectResult> {
    const version = await this.prisma.version.findUnique({
      where: { id: versionId },
      select: { id: true },
    });
    if (!version) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Version introuvable');
    }

    const seances = await this.prisma.seance.findMany({
      where: { versionId },
      select: {
        id: true,
        jour: true,
        creneauDebutId: true,
        nbCreneaux: true,
        salleId: true,
        enseignantId: true,
        groupeId: true,
        typeEnseignementId: true,
      },
      orderBy: [{ jour: 'asc' }, { creneauDebutId: 'asc' }],
    });

    const conflits: ConflitLocal[] = [];
    for (const seance of seances) {
      const resultat = await this.detecterConflits({
        versionId,
        jour: seance.jour,
        creneauDebutId: seance.creneauDebutId,
        nbCreneaux: seance.nbCreneaux,
        salleId: seance.salleId,
        enseignantId: seance.enseignantId,
        groupeId: seance.groupeId,
        typeEnseignementId: seance.typeEnseignementId,
        seanceIdExclude: seance.id,
      });
      for (const conflit of resultat.conflits) {
        conflits.push({
          ...conflit,
          details: { ...conflit.details, seanceId: seance.id },
        });
      }
    }

    return {
      conflits,
      bloquant: conflits.some((c) => c.severite === 'BLOQUANT'),
    };
  }
}