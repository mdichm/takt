// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { zVersionItem } from '@takt/contracts';
import { generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { hash as hacherArgon2 } from 'argon2';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import request, { Agent } from 'supertest';
import { creerPrismaClient } from '@takt/db';
import { PRISMA } from '../common/di/prisma.token';
import { PASSWORD_ARGON2_OPTIONS } from '../../config/password.config';
import { VERIFICATEUR_JWT, VerificateurJwt } from '../common/guards/jwt-verificateur.interface';
import { AppModule } from '../../app.module';

const DOSSIER_CLES = mkdtempSync(join(tmpdir(), 'takt-publication-test-jwt-'));
const premiere = generateKeyPairSync('rsa', { modulusLength: 2048 });
writeFileSync(
  join(DOSSIER_CLES, 'active.private.pem'),
  premiere.privateKey.export({ type: 'pkcs8', format: 'pem' }),
);
writeFileSync(
  join(DOSSIER_CLES, 'active.public.pem'),
  premiere.publicKey.export({ type: 'spki', format: 'pem' }),
);

process.env = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/takt_test',
  JWT_KEYS_DIRECTORY: DOSSIER_CLES,
  JWT_ACTIVE_KEY_ID: 'active',
  JWT_PREVIOUS_KEY_IDS: '',
  JWT_ISSUER: 'takt-test',
  JWT_AUDIENCE: 'takt-api',
  JWT_ACCESS_TTL: '15m',
  JWT_REFRESH_TTL: '7d',
};

const MOT_DE_PASSE = 'MotDePasseTest123!';
const GEST_ID_FOR_TEST = 'gggggggg-gggg-gggg-gggg-gggggggggggg';
process.env.TEST_GEST_ID = GEST_ID_FOR_TEST;

interface ContexteTestGest {
  application: INestApplication;
  prisma: ReturnType<typeof creerPrismaClient>;
  agent: Agent;
  tokenGest: string;
  idGest: string;
}

async function creerContexteTestGest(): Promise<ContexteTestGest> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    providers: [
      { provide: Reflector, useValue: new Reflector() },
      {
        provide: VERIFICATEUR_JWT,
        useValue: {
          verifier: () => ({
            sub: GEST_ID_FOR_TEST,
            role: 'gest' as const,
            departementIds: [],
            typ: 'access',
            jti: 'mock-jti',
            iat: 0,
            nbf: 0,
            exp: 9999999999,
            iss: 'takt-test',
            aud: 'takt-api',
          }),
        },
      },
    ],
  })
    .overrideProvider(PRISMA)
    .useValue(creerPrismaClient(process.env.DATABASE_URL!))
    .compile();

  const verificateur = moduleRef.get(VERIFICATEUR_JWT) as VerificateurJwt;
  verificateur.verifier = () => ({
    sub: GEST_ID_FOR_TEST,
    role: 'gest' as const,
    departementIds: [],
    typ: 'access',
    jti: 'mock-jti',
    iat: 0,
    nbf: 0,
    exp: 9999999999,
    iss: 'takt-test',
    aud: 'takt-api',
  });

  const application = moduleRef.createNestApplication();
  application.setGlobalPrefix('api/v1');
  await application.init();

  const prisma = creerPrismaClient(process.env.DATABASE_URL!);
  const agent = request.agent(application.getHttpServer());

  await prisma.role.upsert({
    where: { code: 'gest' },
    update: {},
    create: { code: 'gest', libelle: 'Gestionnaire' },
  });
  await prisma.role.upsert({
    where: { code: 'admin' },
    update: {},
    create: { code: 'admin', libelle: 'Administrateur' },
  });

  const roleGest = await prisma.role.findUnique({ where: { code: 'gest' } });
  const hash = await hacherArgon2(MOT_DE_PASSE, PASSWORD_ARGON2_OPTIONS);
  const emailGest = `takt-test-gest-${Date.now()}-${Math.random().toString(36).slice(2)}@takt.test`;
  const gest = await prisma.utilisateur.create({
    data: {
      id: GEST_ID_FOR_TEST,
      email: emailGest,
      nom: 'Gest',
      prenom: 'Systeme',
      roleId: roleGest!.id,
      motDePasseHash: hash,
      estActif: true,
    },
  });

  const loginResp = await agent
    .post('/api/v1/auth/login')
    .send({ email: emailGest, motDePasse: MOT_DE_PASSE });
  const tokenGest = loginResp.status === 200 ? loginResp.body.data.accessToken : '';

  return { application, prisma, agent, tokenGest, idGest: gest.id };
}

const ANNEE_ID = '77777777-7777-7777-7777-777777777777';
const SEMESTRE_ID = '66666666-6666-6666-6666-666666666666';
const VERSION_INEXISTANTE_ID = '99999999-9999-9999-9999-999999999999';

describe('Publication de version (TAKT-L10-01)', () => {
  let ctx: ContexteTestGest;
  let versionValideId: string;
  let versionBrouillonId: string;

  beforeAll(async () => {
    ctx = await creerContexteTestGest();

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

    const versionValide = await ctx.prisma.version.create({
      data: {
        semestreId: SEMESTRE_ID,
        anneeId: ANNEE_ID,
        etat: 'valide',
      },
    });
    versionValideId = versionValide.id;

    const versionBrouillon = await ctx.prisma.version.create({
      data: {
        semestreId: SEMESTRE_ID,
        anneeId: ANNEE_ID,
        etat: 'brouillon',
      },
    });
    versionBrouillonId = versionBrouillon.id;
  });

  afterEach(async () => {
    await ctx.prisma.export.deleteMany({ where: { versionId: versionValideId } });
    await ctx.prisma.notification.deleteMany({ where: { utilisateurId: GEST_ID_FOR_TEST } });
    await ctx.prisma.journalAudit.deleteMany({ where: { utilisateurId: GEST_ID_FOR_TEST } });
  });

  afterAll(async () => {
    await ctx.prisma.version.deleteMany({ where: { semestreId: SEMESTRE_ID } });
    await ctx.prisma.semestre.delete({ where: { id: SEMESTRE_ID } });
    await ctx.prisma.anneeUniversitaire.delete({ where: { id: ANNEE_ID } });
    await ctx.prisma.utilisateur.deleteMany({ where: { id: GEST_ID_FOR_TEST } });
    await ctx.prisma.$disconnect();
    await ctx.application.close();
  });

  it('POST /versions/:id/transition publier : succès (200)', async () => {
    const reponse = await ctx.agent
      .post(`/api/v1/versions/${versionValideId}/transition`)
      .set('Authorization', `Bearer ${ctx.tokenGest}`)
      .send({ action: 'publier' })
      .expect(200);

    const data = reponse.body.data;
    expect(data.etat).toBe('publie');
    expect(data.datePublication).toBeDefined();
    expect(data.publiePar).toBe(GEST_ID_FOR_TEST);
    expect(zVersionItem.safeParse(data).success).toBe(true);

    const versionPersistee = await ctx.prisma.version.findUnique({
      where: { id: versionValideId },
    });
    expect(versionPersistee?.etat).toBe('publie');
    expect(versionPersistee?.datePublication).not.toBeNull();
    expect(versionPersistee?.publiePar).toBe(GEST_ID_FOR_TEST);

    const exports = await ctx.prisma.export.findMany({
      where: { versionId: versionValideId },
      orderBy: { format: 'asc' },
    });
    expect(exports.length).toBe(3);
    expect(exports.map((e) => e.format).sort()).toEqual(['ics', 'pdf', 'xlsx']);

    const notifications = await ctx.prisma.notification.findMany({
      where: { type: 'VERSION_PUBLIEE' },
    });
    expect(notifications.length).toBeGreaterThan(0);

    const audits = await ctx.prisma.journalAudit.findMany({
      where: { action: 'PUBLICATION', entiteId: versionValideId },
    });
    expect(audits.length).toBe(1);
    const audit = audits[0];
    expect(audit).toBeDefined();
    expect(audit!.metadonnees).toMatchObject({
      action: 'publier',
      etatSource: 'valide',
      etatCible: 'publie',
      role: 'gest',
    });
  });

  it('refuse si la version n’est pas en état valide (409)', async () => {
    await ctx.agent
      .post(`/api/v1/versions/${versionBrouillonId}/transition`)
      .set('Authorization', `Bearer ${ctx.tokenGest}`)
      .send({ action: 'publier' })
      .expect(409);
  });

  it('refuse une version inexistante (404)', async () => {
    await ctx.agent
      .post(`/api/v1/versions/${VERSION_INEXISTANTE_ID}/transition`)
      .set('Authorization', `Bearer ${ctx.tokenGest}`)
      .send({ action: 'publier' })
      .expect(404);
  });

  it('refuse une seconde publication sur une version déjà publiée (409)', async () => {
    await ctx.agent
      .post(`/api/v1/versions/${versionValideId}/transition`)
      .set('Authorization', `Bearer ${ctx.tokenGest}`)
      .send({ action: 'publier' })
      .expect(409);
  });
});