// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { Agent } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerPrismaClient } from '@takt/db';
import { zNotificationListe } from '@takt/contracts';
import { hash as hacherArgon2 } from 'argon2';
import { PRISMA } from '../common/di/prisma.token';

const DATABASE_URL_TEST =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/takt_test';
const DOSSIER_CLES = mkdtempSync(join(tmpdir(), 'takt-notifications-test-jwt-'));
const premiere = generateKeyPairSync('rsa', { modulusLength: 2048 });
writeFileSync(join(DOSSIER_CLES, 'active.private.pem'), premiere.privateKey.export({ type: 'pkcs8', format: 'pem' }));
writeFileSync(join(DOSSIER_CLES, 'active.public.pem'), premiere.publicKey.export({ type: 'spki', format: 'pem' }));

const ID_UTILISATEUR = 'b7b7b7b7-b7b7-4b7b-b7b7-b7b7b7b7b7b7';
const MOT_DE_PASSE = 'MotDePasseTest123!';

describe('GET /api/v1/notifications (TAKT-L14-18)', () => {
  let application: INestApplication;
  let prisma: ReturnType<typeof creerPrismaClient>;
  let agent: Agent;
  let accessToken: string;

  beforeAll(async () => {
    process.env = {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: DATABASE_URL_TEST,
      JWT_KEYS_DIRECTORY: DOSSIER_CLES,
      JWT_ACTIVE_KEY_ID: 'active',
      JWT_PREVIOUS_KEY_IDS: '',
      JWT_ISSUER: 'takt-test',
      JWT_AUDIENCE: 'takt-api',
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL: '7d',
    };
    const { AppModule } = await import('../../app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PRISMA)
      .useValue(creerPrismaClient(DATABASE_URL_TEST))
      .compile();

    application = moduleRef.createNestApplication();
    application.setGlobalPrefix('api/v1');
    await application.init();
    prisma = creerPrismaClient(DATABASE_URL_TEST);
    agent = request.agent(application.getHttpServer());

    const role = await prisma.role.upsert({
      where: { code: 'gest' },
      update: {},
      create: { code: 'gest', libelle: 'Gestionnaire' },
    });
    const utilisateur = await prisma.utilisateur.create({
      data: {
        id: ID_UTILISATEUR,
        email: 'notifications.audit@takt.test',
        nom: 'Audit',
        prenom: 'Notifications',
        roleId: role.id,
        motDePasseHash: await hacherArgon2(MOT_DE_PASSE),
        estActif: true,
      },
    });
    await prisma.notification.create({
      data: {
        utilisateurId: utilisateur.id,
        type: 'TEST_AUDIT',
        titre: 'Notification de test',
        message: 'La notification doit être visible par son destinataire.',
      },
    });

    const reponseLogin = await agent
      .post('/api/v1/auth/login')
      .send({ email: utilisateur.email, motDePasse: MOT_DE_PASSE });
    expect(reponseLogin.status).toBe(200);
    accessToken = reponseLogin.body.data.accessToken as string;
  });

  afterAll(async () => {
    await prisma?.notification.deleteMany({ where: { utilisateurId: ID_UTILISATEUR } });
    await prisma?.journalAudit.deleteMany({ where: { utilisateurId: ID_UTILISATEUR } });
    await prisma?.sessionRefresh.deleteMany({ where: { utilisateurId: ID_UTILISATEUR } });
    await prisma?.utilisateur.deleteMany({ where: { id: ID_UTILISATEUR } });
    await prisma?.$disconnect();
    await application?.close();
    rmSync(DOSSIER_CLES, { recursive: true, force: true });
  });

  it('expose la liste paginée des notifications de l’utilisateur authentifié', async () => {
    const reponse = await agent
      .get('/api/v1/notifications?page=1&pageSize=20')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(reponse.body.error).toBeNull();
    expect(reponse.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 1 });
    const donnees = zNotificationListe.parse(reponse.body);
    expect(donnees.data).toHaveLength(1);
    expect(donnees.data[0]).toMatchObject({
      utilisateurId: ID_UTILISATEUR,
      type: 'TEST_AUDIT',
      titre: 'Notification de test',
    });
  });
});
