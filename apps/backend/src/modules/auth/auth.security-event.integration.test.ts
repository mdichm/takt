// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerPrismaClient } from '@takt/db';
import { PRISMA } from '../common/di/prisma.token';
import { PasswordService } from './password.service';

const DOSSIER_CLES = mkdtempSync(join(tmpdir(), 'takt-auth-sec-test-jwt-'));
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

describe('Journal de sécurité : login / login échoué (TAKT-L10-06)', () => {
  let application: INestApplication;
  // any-justify: request(supertest) retourne TestAgent, incompatibles avec SuperAgentTest des types @types/supertest
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let agent: any;
  let prisma: ReturnType<typeof creerPrismaClient>;
  let idUtilisateur: string;

  const emailUnique = () =>
    `takt-sec-${Date.now()}-${Math.random().toString(36).slice(2)}@takt.test`;

  beforeAll(async () => {
    const { AppModule } = await import('../../app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PRISMA)
      .useValue(creerPrismaClient(process.env.DATABASE_URL!))
      .compile();
    application = moduleRef.createNestApplication();
    application.setGlobalPrefix('api/v1');
    await application.init();

    agent = request(application.getHttpServer());
    prisma = creerPrismaClient(process.env.DATABASE_URL!);

    const passwordService = moduleRef.get(PasswordService);
    const role = await prisma.role.upsert({
      where: { code: 'gest' },
      update: {},
      create: { code: 'gest', libelle: 'Gestionnaire' },
    });

    const hash = await passwordService.hash(MOT_DE_PASSE);
    const email = emailUnique();
    const utilisateur = await prisma.utilisateur.create({
      data: {
        email,
        nom: 'Securite',
        prenom: 'Test',
        motDePasseHash: hash,
        roleId: role.id,
        estActif: true,
      },
    });
    idUtilisateur = utilisateur.id;
  });

  afterAll(async () => {
    await prisma.sessionRefresh.deleteMany({ where: { utilisateurId: idUtilisateur } });
    await prisma.utilisateur.delete({ where: { id: idUtilisateur } });
    await prisma.role.deleteMany({ where: { code: 'gest', libelle: 'Gestionnaire' } });
    await prisma.$disconnect();
    await application.close();
    rmSync(DOSSIER_CLES, { recursive: true, force: true });
  });

  it('enregistre LOGIN_FAILED puis LOGIN_SUCCESS dans SecurityEvent', async () => {
    const email = (await prisma.utilisateur.findUnique({
      where: { id: idUtilisateur },
      select: { email: true },
    }))!.email;

    // 1. Tentative échouée (mauvais mot de passe) -> LOGIN_FAILED, utilisateurId null
    const resEchec = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'inconnu@takt.test', motDePasse: 'faux' });
    expect(resEchec.status).toBe(401);

    const echec = await prisma.securityEvent.findFirst({
      where: { type: 'LOGIN_FAILED', utilisateurId: null },
      orderBy: { createdAt: 'desc' },
    });
    expect(echec).not.toBeNull();
    expect(echec!.type).toBe('LOGIN_FAILED');

    // 2. Connexion réussie -> LOGIN_SUCCESS avec utilisateurId
    const resSucces = await agent
      .post('/api/v1/auth/login')
      .send({ email, motDePasse: MOT_DE_PASSE });
    expect(resSucces.status).toBe(200);

    const succes = await prisma.securityEvent.findFirst({
      where: { type: 'LOGIN_SUCCESS', utilisateurId: idUtilisateur },
      orderBy: { createdAt: 'desc' },
    });
    expect(succes).not.toBeNull();
    expect(succes!.type).toBe('LOGIN_SUCCESS');
    expect(succes!.utilisateurId).toBe(idUtilisateur);
  });
});
