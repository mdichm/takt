// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  creerContexteTestReferentiels,
  type ContexteTestReferentiels,
  nettoyerContexteTest,
} from '../referentiels/test-helper.integration';

const ANNEE_ID = '77777777-7777-7777-7777-777777777777';
const ANNEE_CIBLE_ID = '77777777-7777-7777-7777-777777777778';
const ANNEE_TER_ID = '77777777-7777-7777-7777-777777777779';
const SEMESTRE_ID = '66666666-6666-6666-6666-666666666666';
const SEMESTRE_CIBLE_ID = '66666666-6666-6666-6666-666666666667';
const SEMESTRE_TER_ID = '66666666-6666-6666-6666-666666666668';
const VERSION_SOURCE_ID = '88888888-8888-8888-8888-888888888888';
const VERSION_INEXISTANTE_ID = '99999999-9999-9999-9999-999999999999';

const CIBLE = {
  libelleAnnee: '2026-2027',
  numeroSemestre: 2,
  dateDebutAnnee: '2026-09-01',
  dateFinAnnee: '2027-08-31',
  dateDebutSemestre: '2027-02-01',
  dateFinSemestre: '2027-07-31',
};

const CIBLE_BIS = {
  libelleAnnee: '2027-2028',
  numeroSemestre: 1,
  dateDebutAnnee: '2027-09-01',
  dateFinAnnee: '2028-06-30',
  dateDebutSemestre: '2027-09-01',
  dateFinSemestre: '2028-01-31',
};

const CIBLE_TER = {
  libelleAnnee: '2028-2029',
  numeroSemestre: 2,
  dateDebutAnnee: '2028-09-01',
  dateFinAnnee: '2029-06-30',
  dateDebutSemestre: '2029-02-01',
  dateFinSemestre: '2029-07-31',
};

describe('Versions duplication (TAKT-L10-07)', () => {
  let ctx: ContexteTestReferentiels;

  beforeAll(async () => {
    ctx = await creerContexteTestReferentiels();

    await ctx.prisma.anneeUniversitaire.upsert({
      where: { id: ANNEE_ID },
      update: {},
      create: {
        id: ANNEE_ID,
        libelle: '2024-2025',
        dateDebut: new Date('2024-09-01'),
        dateFin: new Date('2025-06-30'),
      },
    });
    await ctx.prisma.semestre.upsert({
      where: { id: SEMESTRE_ID },
      update: {},
      create: {
        id: SEMESTRE_ID,
        numero: 1,
        anneeUniversitaireId: ANNEE_ID,
        dateDebut: new Date('2024-09-01'),
        dateFin: new Date('2025-01-31'),
      },
    });

    // Année et semestre cible pré-créés (IDs fixes, pour assertions)
    await ctx.prisma.anneeUniversitaire.upsert({
      where: { id: ANNEE_CIBLE_ID },
      update: {},
      create: {
        id: ANNEE_CIBLE_ID,
        libelle: CIBLE.libelleAnnee,
        dateDebut: new Date(CIBLE.dateDebutAnnee),
        dateFin: new Date(CIBLE.dateFinAnnee),
      },
    });
    await ctx.prisma.semestre.upsert({
      where: { id: SEMESTRE_CIBLE_ID },
      update: {},
      create: {
        id: SEMESTRE_CIBLE_ID,
        numero: CIBLE.numeroSemestre,
        anneeUniversitaireId: ANNEE_CIBLE_ID,
        dateDebut: new Date(CIBLE.dateDebutSemestre),
        dateFin: new Date(CIBLE.dateFinSemestre),
      },
    });

    // Année et semestre cible TER (pour le test de garde 409)
    await ctx.prisma.anneeUniversitaire.upsert({
      where: { libelle: CIBLE_TER.libelleAnnee },
      update: {},
      create: {
        id: '77777777-7777-7777-7777-777777777779',
        libelle: CIBLE_TER.libelleAnnee,
        dateDebut: new Date(CIBLE_TER.dateDebutAnnee),
        dateFin: new Date(CIBLE_TER.dateFinAnnee),
      },
    });
    await ctx.prisma.semestre.upsert({
      where: {
        anneeUniversitaireId_numero: {
          anneeUniversitaireId: '77777777-7777-7777-7777-777777777779',
          numero: CIBLE_TER.numeroSemestre,
        },
      },
      update: {},
      create: {
        id: '66666666-6666-6666-6666-666666666668',
        numero: CIBLE_TER.numeroSemestre,
        anneeUniversitaireId: '77777777-7777-7777-7777-777777777779',
        dateDebut: new Date(CIBLE_TER.dateDebutSemestre),
        dateFin: new Date(CIBLE_TER.dateFinSemestre),
      },
    });

    await ctx.prisma.version.create({
      data: {
        id: VERSION_SOURCE_ID,
        semestreId: SEMESTRE_ID,
        anneeId: ANNEE_ID,
        etat: 'archive',
      },
    });
  });

  afterAll(async () => {
    await ctx.prisma.snapshot.deleteMany({ where: { versionId: VERSION_SOURCE_ID } });
    await ctx.prisma.snapshot.deleteMany({ where: { versionId: { not: VERSION_SOURCE_ID } } });
    await ctx.prisma.contrainte.deleteMany({ where: { versionId: VERSION_SOURCE_ID } });
    await ctx.prisma.contrainte.deleteMany({ where: { versionId: { not: VERSION_SOURCE_ID } } });
    await ctx.prisma.verrouSeance.deleteMany({ where: { versionId: VERSION_SOURCE_ID } });
    await ctx.prisma.verrouSeance.deleteMany({ where: { versionId: { not: VERSION_SOURCE_ID } } });
    await ctx.prisma.seance.deleteMany({ where: { versionId: VERSION_SOURCE_ID } });
    await ctx.prisma.seance.deleteMany({ where: { versionId: { not: VERSION_SOURCE_ID } } });
    await ctx.prisma.affectationPedagogique.deleteMany({ where: { versionId: VERSION_SOURCE_ID } });
    await ctx.prisma.affectationPedagogique.deleteMany({ where: { versionId: { not: VERSION_SOURCE_ID } } });
    await ctx.prisma.version.deleteMany({ where: { semestreId: SEMESTRE_ID } });
    await ctx.prisma.version.deleteMany({ where: { semestreId: SEMESTRE_CIBLE_ID } });
    await ctx.prisma.version.deleteMany({ where: { semestreId: SEMESTRE_TER_ID } });
    await ctx.prisma.semestre.deleteMany({ where: { id: SEMESTRE_ID } });
    await ctx.prisma.semestre.deleteMany({ where: { id: SEMESTRE_CIBLE_ID } });
    await ctx.prisma.semestre.deleteMany({ where: { id: SEMESTRE_TER_ID } });
    await ctx.prisma.anneeUniversitaire.delete({ where: { id: ANNEE_ID } });
    await ctx.prisma.anneeUniversitaire.deleteMany({ where: { id: ANNEE_CIBLE_ID } });
    await ctx.prisma.anneeUniversitaire.deleteMany({ where: { id: ANNEE_TER_ID } });
    await nettoyerContexteTest(ctx);
  });

  describe('POST /versions/:id/dupliquer avec cible (nouvelle année/semestre)', () => {
    it('duplique une version archivée vers un nouveau semestre (201)', async () => {
      const reponse = await ctx.agent
        .post(`/api/v1/versions/${VERSION_SOURCE_ID}/dupliquer`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .send(CIBLE)
        .expect(201);

      expect(reponse.body.data.etat).toBe('initial');
      expect(reponse.body.data.semestreId).toBe(SEMESTRE_CIBLE_ID);
      expect(reponse.body.data.anneeId).toBe(ANNEE_CIBLE_ID);
      expect(reponse.body.data.snapshotId).toBeNull();

      const source = await ctx.prisma.version.findUnique({ where: { id: VERSION_SOURCE_ID } });
      expect(source?.etat).toBe('archive');

      const nouvelleVersionId = reponse.body.data.id;
      ctx.idsACleaner.push(nouvelleVersionId);

      const snapshots = await ctx.prisma.snapshot.findMany({
        where: { versionId: nouvelleVersionId },
      });
      expect(snapshots.length).toBeGreaterThan(0);
    });

    it('journalise l’audit DUPLICATION', async () => {
      const reponse = await ctx.agent
        .post(`/api/v1/versions/${VERSION_SOURCE_ID}/dupliquer`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .send(CIBLE_BIS)
        .expect(201);
      ctx.idsACleaner.push(reponse.body.data.id);

      const audits = await ctx.prisma.journalAudit.findMany({
        where: { action: 'DUPLICATION', entite: 'Version' },
        orderBy: { horodatage: 'desc' },
        take: 1,
      });
      expect(audits.length).toBe(1);
      expect(audits[0]!.metadonnees).toMatchObject({
        sourceVersionId: VERSION_SOURCE_ID,
      });
    });
  });

  describe('POST /versions/:id/dupliquer sans cible (rétrocompatibilité)', () => {
    it('duplique sur le même semestre avec version vide (201)', async () => {
      const reponse = await ctx.agent
        .post(`/api/v1/versions/${VERSION_SOURCE_ID}/dupliquer`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .expect(201);

      expect(reponse.body.data.etat).toBe('initial');
      expect(reponse.body.data.semestreId).toBe(SEMESTRE_ID);
      ctx.idsACleaner.push(reponse.body.data.id);
    });
  });

  describe('GET /versions/:id/dupliquer/apercu', () => {
    it('retourne le volume à dupliquer (200)', async () => {
      const reponse = await ctx.agent
        .get(`/api/v1/versions/${VERSION_SOURCE_ID}/dupliquer/apercu`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .expect(200);

      expect(reponse.body.data.nombreAffectations).toBe(0);
      expect(reponse.body.data.nombreSeances).toBe(0);
      expect(reponse.body.data.nombreVerrous).toBe(0);
      expect(reponse.body.data.nombreContraintes).toBe(0);
      expect(reponse.body.data.nombreSnapshots).toBe(0);
    });

    it('rejette 404 si la version n’existe pas', async () => {
      await ctx.agent
        .get(`/api/v1/versions/${VERSION_INEXISTANTE_ID}/dupliquer/apercu`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .expect(404);
    });

    it('rejette 409 si la version n’est pas archivée', async () => {
      const brouillon = await ctx.agent
        .post('/api/v1/versions')
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .send({ semestreId: SEMESTRE_ID })
        .expect(201);
      ctx.idsACleaner.push(brouillon.body.data.id);

      await ctx.agent
        .get(`/api/v1/versions/${brouillon.body.data.id}/dupliquer/apercu`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .expect(409);
    });
  });

  describe('Gardes', () => {
    it('rejette 404 si la version source n’existe pas', async () => {
      await ctx.agent
        .post(`/api/v1/versions/${VERSION_INEXISTANTE_ID}/dupliquer`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .send(CIBLE)
        .expect(404);
    });

    it('rejette 409 si la version source n’est pas archivée', async () => {
      const brouillon = await ctx.agent
        .post('/api/v1/versions')
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .send({ semestreId: SEMESTRE_ID })
        .expect(201);
      ctx.idsACleaner.push(brouillon.body.data.id);

      await ctx.agent
        .post(`/api/v1/versions/${brouillon.body.data.id}/dupliquer`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .send(CIBLE)
        .expect(409);
    });

    it('rejette 409 si une version non archivée existe déjà sur le semestre cible', async () => {
      const premier = await ctx.agent
        .post(`/api/v1/versions/${VERSION_SOURCE_ID}/dupliquer`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .send(CIBLE_TER)
        .expect(201);
      ctx.idsACleaner.push(premier.body.data.id);

      await ctx.agent
        .post(`/api/v1/versions/${VERSION_SOURCE_ID}/dupliquer`)
        .set('Authorization', `Bearer ${ctx.tokenAdmin}`)
        .send(CIBLE_TER)
        .expect(409);
    });
  });
});