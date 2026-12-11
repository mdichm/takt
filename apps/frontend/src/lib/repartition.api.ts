// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { api } from './api';
import { normaliserListe, type ListePaginee as ListeNormalisee } from './listes-paginees';
import {
  zAffectationPedagogique,
  type AffectationPedagogique,
  type AffectationPedagogiqueCreate,
  type AffectationPedagogiqueUpdate,
  zEnseignant,
  type Enseignant,
  zSalle,
  type Salle,
  zGroupe,
  type Groupe,
  zMatiere,
  type Matiere,
  zPlanEtudes,
  type PlanEtudes,
  type PlanEtudesResolution,
  zPlanEtudesMatiere,
  type PlanEtudesMatiere,
  zRepartitionValider,
  type RepartitionValiderInput,
  zRepartitionAnnuler,
  type RepartitionAnnulerInput,
  zStatutValidationRepartition,
  type StatutValidationRepartition,
  type RevalidationDetecterInput,
  zRevalidationDetecterReponse,
  type RevalidationDetecterReponse,
  type RevalidationValiderInput,
  zRevalidationValiderReponse,
  type RevalidationValiderReponse,
  zTypeEnseignement,
  type TypeEnseignement,
  zDepartement,
  type Departement,
  zEnvelope,
} from '@takt/contracts';
import { zReponseListe } from './validation';

/*──────────────────────────────────────────────────────────────────────────────
  Normalisation des enveloppes de liste hétérogènes (C8)

  Certains endpoints retournent { data: T[], meta } directement (affectations,
  groupes, départements) alors que d'autres retournent
  { data: { items: T[], meta } } (enseignants, matières, types d'enseignement,
  plans d'études). Ce normalisateur accepte les deux formats.
──────────────────────────────────────────────────────────────────────────────*/

/*──────────────────────────────────────────────────────────────────────────────
  Schémas de réponse d'enveloppe (pour validation via api.get/post)
──────────────────────────────────────────────────────────────────────────────*/

const zEnveloppeAffectations = zReponseListe(zAffectationPedagogique);
const zEnveloppePlanEtudesMatieres = zReponseListe(zPlanEtudesMatiere);
const zEnveloppeValider = zEnvelope(zRepartitionValider);
const zEnveloppeAnnuler = zEnvelope(zRepartitionAnnuler);
const zEnveloppeStatutValidation = zReponseListe(zStatutValidationRepartition);
const zEnveloppeRevalidationDetecter = zEnvelope(zRevalidationDetecterReponse);
const zEnveloppeRevalidationValider = zEnvelope(zRevalidationValiderReponse);
const zEnveloppeDepartements = zReponseListe(zDepartement);
const zEnveloppePlanEtudes = zReponseListe(zPlanEtudes);
const zEnveloppeEnseignants = zReponseListe(zEnseignant);
const zEnveloppeSalles = zReponseListe(zSalle);
const zEnveloppeGroupes = zReponseListe(zGroupe);
const zEnveloppeTypesEnseignement = zReponseListe(zTypeEnseignement);
const zEnveloppeMatieres = zReponseListe(zMatiere);

/*──────────────────────────────────────────────────────────────────────────────
  Client API typé — Répartition (TAKT-L05-06)
──────────────────────────────────────────────────────────────────────────────*/

export const repartitionApi = {
  /*───── Affectations pédagogiques ─────*/

  /** Liste paginée des affectations d'une version/semestre/département. */
  async listerAffectations(
    versionId: string,
    departementId?: string,
    page = 1,
    pageSize = 50,
  ): Promise<ListeNormalisee<AffectationPedagogique>> {
    const params = new URLSearchParams({
      versionId,
      page: String(page),
      pageSize: String(pageSize),
    });
    // Un `departementId` vide est rejeté par `zUuid.optional()` côté backend
    // (une chaîne vide n'est pas un UUID absent) : on omet le paramètre.
    if (departementId) {
      params.set('departementId', departementId);
    }
    const reponse = await api.get<unknown>(
      `/affectations?${params.toString()}`,
      { schema: zEnveloppeAffectations },
    );
    return normaliserListe(reponse, zAffectationPedagogique);
  },

  /** Crée une affectation pédagogique (POST /affectations). */
  async creerAffectation(
    donnees: AffectationPedagogiqueCreate,
  ): Promise<AffectationPedagogique> {
    const reponse = await api.post<AffectationPedagogique>(
      '/affectations',
      donnees,
      { schema: zEnveloppeAffectations },
    );
    if (!reponse.data) {
      throw new Error('Aucune donnée retournée à la création d’affectation.');
    }
    return reponse.data as AffectationPedagogique;
  },

  /** Met à jour une affectation pédagogique (PATCH /affectations/:id). */
  async mettreAJourAffectation(
    id: string,
    donnees: AffectationPedagogiqueUpdate,
  ): Promise<AffectationPedagogique> {
    const reponse = await api.patch<AffectationPedagogique>(
      `/affectations/${id}`,
      donnees,
      { schema: zEnveloppeAffectations },
    );
    if (!reponse.data) {
      throw new Error('Aucune donnée retournée à la mise à jour d’affectation.');
    }
    return reponse.data as AffectationPedagogique;
  },

  /** Supprime une affectation pédagogique (DELETE /affectations/:id). */
  async supprimerAffectation(id: string): Promise<void> {
    await api.del(`/affectations/${id}`);
  },

  /*───── Plan d'études — matières ─────*/
  /** Liste les matières d'un plan d'études (GET /plans-etudes/:id/matieres). */
  async listerMatieresPlanEtudes(planEtudesId: string): Promise<ListeNormalisee<PlanEtudesMatiere>> {
    const reponse = await api.get<unknown>(
      `/plans-etudes/${planEtudesId}/matieres`,
      { schema: zEnveloppePlanEtudesMatieres },
    );
    return normaliserListe(reponse, zPlanEtudesMatiere);
  },

  /*───── Plans d'études ─────*/
  /**
   * Liste les plans d'études d'un département/semestre (GET /plans-etudes).
   *
   * Les filtres correspondent à la clé de résolution d'un plan : un plan est
   * identifié par `(niveauId, anneeUniversitaireId, semestreId)` et rattaché à
   * un département. Un même semestre pouvant porter plusieurs niveaux, le
   * filtre `anneeUniversitaireId` permet de restreindre à l'année de la
   * version sélectionnée.
   */
  async listerPlansEtudes(filtres: {
    departementId?: string;
    semestreId: string;
    anneeUniversitaireId?: string;
  }): Promise<ListeNormalisee<PlanEtudes>> {
    const params = new URLSearchParams({
      semestreId: filtres.semestreId,
      page: '1',
      pageSize: '50',
    });
    // Un `departementId` vide est rejeté par `zUuid.optional()` côté backend
    // (une chaîne vide n'est pas un UUID absent) : on omet le paramètre.
    if (filtres.departementId) {
      params.set('departementId', filtres.departementId);
    }
    if (filtres.anneeUniversitaireId) {
      params.set('anneeUniversitaireId', filtres.anneeUniversitaireId);
    }
    const reponse = await api.get<unknown>(
      `/plans-etudes?${params.toString()}`,
      { schema: zEnveloppePlanEtudes },
    );
    return normaliserListe(reponse, zPlanEtudes);
  },

  /**
   * Résout les plans d'études d'un département (GET /plans-etudes/resolution).
   *
   * La clé de résolution est `(departementId, anneeId, semestreId)` : elle
   * neutralise l'ambiguïté liée aux années universitaires successives et aux
   * plusieurs niveaux d'un même département (ANO-02).
   */
  async resoudrePlansEtudes(
    resolution: PlanEtudesResolution,
  ): Promise<ListeNormalisee<PlanEtudes>> {
    const params = new URLSearchParams({
      departementId: resolution.departementId,
      anneeId: resolution.anneeId,
      semestreId: resolution.semestreId,
    });
    const reponse = await api.get<unknown>(
      `/plans-etudes/resolution?${params.toString()}`,
      { schema: zEnveloppePlanEtudes },
    );
    return normaliserListe(reponse, zPlanEtudes);
  },

  /*───── Référentiels — enseignants ─────*/
  /** Liste les enseignants du périmètre du département connecté. */
  async listerEnseignants(): Promise<ListeNormalisee<Enseignant>> {
    const reponse = await api.get<unknown>(
      '/referentiels/enseignants',
      { schema: zEnveloppeEnseignants },
    );
    return normaliserListe(reponse, zEnseignant);
  },

  /** Liste les salles (pagination bornée pour résolution des libellés). */
  async listerSalles(): Promise<ListeNormalisee<Salle>> {
    const reponse = await api.get<unknown>(
      '/referentiels/salles',
      { schema: zEnveloppeSalles },
    );
    return normaliserListe(reponse, zSalle);
  },

  /*───── Référentiels — groupes ─────*/
  /** Liste les groupes. */
  async listerGroupes(): Promise<ListeNormalisee<Groupe>> {
    const reponse = await api.get<unknown>(
      '/referentiels/groupes',
      { schema: zEnveloppeGroupes },
    );
    return normaliserListe(reponse, zGroupe);
  },

  /*───── Référentiels — types d'enseignement ─────*/
  /** Liste les types d'enseignement (CM, TD, TP, …). */
  async listerTypesEnseignement(): Promise<ListeNormalisee<TypeEnseignement>> {
    const reponse = await api.get<unknown>(
      '/referentiels/type-enseignements',
      { schema: zEnveloppeTypesEnseignement },
    );
    return normaliserListe(reponse, zTypeEnseignement);
  },

  /*───── Référentiels — matières ─────*/
  /** Liste les matières. */
  async listerMatieres(): Promise<ListeNormalisee<Matiere>> {
    const reponse = await api.get<unknown>(
      '/referentiels/matieres',
      { schema: zEnveloppeMatieres },
    );
    return normaliserListe(reponse, zMatiere);
  },

  /*───── Validation de répartition ─────*/
  /** Valide la répartition pédagogique d'un département (POST /repartition/valider). */
  async validerRepartition(
    donnees: RepartitionValiderInput,
  ): Promise<unknown> {
    return api.post<unknown>('/repartition/valider', donnees, {
      schema: zEnveloppeValider,
    });
  },

  /*───── Annulation de répartition (EX-REP-05) — D5-bis ─────*/
  /** Annule la répartition d'un département (retour à initial). */
  async annulerRepartition(
    donnees: RepartitionAnnulerInput,
  ): Promise<unknown> {
    return api.post<unknown>('/repartition/annuler', donnees, {
      schema: zEnveloppeAnnuler,
    });
  },

  /*───── États de validation ─────*/
  /** Détecte les départements impactés (POST /repartition/revalidation/detecter). */
  async detecterRevalidation(
    donnees: RevalidationDetecterInput,
  ): Promise<RevalidationDetecterReponse> {
    const reponse = await api.post<RevalidationDetecterReponse>(
      '/repartition/revalidation/detecter',
      donnees,
      { schema: zEnveloppeRevalidationDetecter },
    );
    if (!reponse.data) {
      throw new Error('Aucune donnée retournée à la détection d’impacts.');
    }
    return reponse.data as RevalidationDetecterReponse;
  },

  /** Liste les statuts de validation par département (GET /repartition/revalidation/statuts). */
  async listerStatutsValidation(
    versionId: string,
  ): Promise<StatutValidationRepartition[]> {
    const params = new URLSearchParams({ versionId });
    const reponse = await api.get<unknown>(
      `/repartition/revalidation/statuts?${params.toString()}`,
      { schema: zEnveloppeStatutValidation },
    );
    if (!reponse.data) {
      return [] as StatutValidationRepartition[];
    }
    return reponse.data as StatutValidationRepartition[];
  },

  /** Revalide un département (POST /repartition/revalidation/valider). */
  async revaliderDepartement(
    donnees: RevalidationValiderInput,
  ): Promise<RevalidationValiderReponse> {
    const reponse = await api.post<RevalidationValiderReponse>(
      '/repartition/revalidation/valider',
      donnees,
      { schema: zEnveloppeRevalidationValider },
    );
    if (!reponse.data) {
      throw new Error('Aucune donnée retournée à la revalidation.');
    }
    return reponse.data as RevalidationValiderReponse;
  },

  /*───── Référentiels — départements ─────*/
  /** Liste tous les départements (GET /referentiels/departements). */
  async listerDepartements(): Promise<ListeNormalisee<Departement>> {
    const reponse = await api.get<unknown>(
      '/referentiels/departements',
      { schema: zEnveloppeDepartements },
    );
    return normaliserListe(reponse, zDepartement);
  },
};

export type { ListeNormalisee };
export type {
  AffectationPedagogique,
  AffectationPedagogiqueCreate,
  AffectationPedagogiqueUpdate,
  Departement,
  Enseignant,
  Groupe,
  Matiere,
  PlanEtudes,
  PlanEtudesMatiere,
  RepartitionValiderInput,
  RepartitionAnnulerInput,
  Salle,
  StatutValidationRepartition,
  TypeEnseignement,
};
