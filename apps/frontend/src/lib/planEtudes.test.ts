// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import type { PlanEtudes, PlanEtudesMatiere } from '@takt/contracts';
import { filtrerPlansParResolution, fusionnerMatieresPlan } from './planEtudes';

const DEPARTEMENT_ID = '11111111-1111-4111-8111-111111111111';
const AUTRE_DEPARTEMENT_ID = '22222222-2222-4222-8222-222222222222';
const ANNEE_ID = '33333333-3333-4333-8333-333333333333';
const AUTRE_ANNEE_ID = '44444444-4444-4444-8444-444444444444';
const SEMESTRE_ID = '55555555-5555-4555-8555-555555555555';
const AUTRE_SEMESTRE_ID = '66666666-6666-4666-8666-666666666666';

function creerPlan(overrides: Partial<PlanEtudes> = {}): PlanEtudes {
  return {
    id: '77777777-7777-4777-8777-777777777777',
    parcoursId: '88888888-8888-4888-8888-888888888888',
    niveauId: '99999999-9999-4999-8999-999999999999',
    anneeUniversitaireId: ANNEE_ID,
    semestreId: SEMESTRE_ID,
    departementId: DEPARTEMENT_ID,
    libelleParcours: 'Informatique',
    libelleNiveau: 'Licence 1',
    nombreMatieres: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function creerMatiere(overrides: Partial<PlanEtudesMatiere> = {}): PlanEtudesMatiere {
  return {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    planEtudesId: '77777777-7777-4777-8777-777777777777',
    matiereId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    typeEnseignementId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    matiereLibelle: 'Algorithmique',
    typeEnseignementLibelle: 'Cours magistral',
    volumeHoraire: 30,
    dureeCreneaux: 60,
    coefficient: 2,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('filtrerPlansParResolution (ANO-02)', () => {
  it('retient les plans correspondant au département, à l’année et au semestre', () => {
    const plan = creerPlan();
    const resultat = filtrerPlansParResolution([plan], {
      departementId: DEPARTEMENT_ID,
      anneeId: ANNEE_ID,
      semestreId: SEMESTRE_ID,
    });

    expect(resultat).toHaveLength(1);
    expect(resultat[0]?.id).toBe(plan.id);
  });

  it('écarte un plan d’un autre département', () => {
    const resultat = filtrerPlansParResolution([creerPlan()], {
      departementId: AUTRE_DEPARTEMENT_ID,
      anneeId: ANNEE_ID,
      semestreId: SEMESTRE_ID,
    });

    expect(resultat).toHaveLength(0);
  });

  it('écarte un plan d’une autre année universitaire', () => {
    const resultat = filtrerPlansParResolution([creerPlan()], {
      departementId: DEPARTEMENT_ID,
      anneeId: AUTRE_ANNEE_ID,
      semestreId: SEMESTRE_ID,
    });

    expect(resultat).toHaveLength(0);
  });

  it('écarte un plan d’un autre semestre', () => {
    const resultat = filtrerPlansParResolution([creerPlan()], {
      departementId: DEPARTEMENT_ID,
      anneeId: ANNEE_ID,
      semestreId: AUTRE_SEMESTRE_ID,
    });

    expect(resultat).toHaveLength(0);
  });

  it('retient plusieurs plans (plusieurs niveaux) du même département', () => {
    const plans = [
      creerPlan({ id: '77777777-7777-4777-8777-777777777777' }),
      creerPlan({ id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' }),
    ];
    const resultat = filtrerPlansParResolution(plans, {
      departementId: DEPARTEMENT_ID,
      anneeId: ANNEE_ID,
      semestreId: SEMESTRE_ID,
    });

    expect(resultat).toHaveLength(2);
  });
});

describe('fusionnerMatieresPlan', () => {
  it('fusionne les matières de plusieurs plans sans doublon', () => {
    const matieres = fusionnerMatieresPlan([
      [creerMatiere({ matiereId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' })],
      [
        creerMatiere({
          id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          matiereId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
        }),
      ],
    ]);

    expect(matieres).toHaveLength(2);
  });

  it('ne retient qu’une occurrence d’une matière présente dans plusieurs plans', () => {
    const matieres = fusionnerMatieresPlan([
      [creerMatiere()],
      [
        creerMatiere({
          id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          volumeHoraire: 45,
        }),
      ],
    ]);

    expect(matieres).toHaveLength(1);
    expect(matieres[0]?.volumeHoraire).toBe(30);
  });

  it('renvoie une liste vide quand aucun plan n’est résolu', () => {
    expect(fusionnerMatieresPlan([])).toEqual([]);
  });
});
