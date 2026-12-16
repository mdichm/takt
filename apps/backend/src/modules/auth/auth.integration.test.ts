// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { Agent } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerPrismaClient } from '@takt/db';
import { PRISMA } from '../common/di/prisma.token';
import { PasswordService } from './password.service';

const DOSSIER_CLES = mkdtempSync(join(tmpdir(), 'takt-auth-test-jwt-'));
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

let application: INestApplication;
let prisma: ReturnType<typeof creerPrismaClient>;
let agent: Agent;
let idGestionnaire: string;
let emailGestionnaire: string;
const idsACleaner: string[] = [];

const emailUnique = () =>
  `takt-test-${Date.now()}-${Math.random().toString(36).slice(2)}@takt.test`;

describe('POST /auth/login, /auth/refresh, /auth/logout (TAKT-L03-03)', () => {
  beforeAll(async () => {
    const { AppModule } = await import('../../app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PRISMA)
      .useValue(creerPrismaClient(process.env.DATABASE_URL!))
      .compile();
    application = moduleRef.createNestApplication();
    application.setGlobalPrefix('api/v1');
    const instanceExpress = application.getHttpAdapter().getInstance() as {
      set: (nom: string, valeur: number) => void;
    };
    instanceExpress.set('trust proxy', 1);
    await application.init();

    prisma = creerPrismaClient(process.env.DATABASE_URL!);
    agent = request.agent(application.getHttpServer());

    const passwordService = moduleRef.get(PasswordService);

    const role = await prisma.role.upsert({
      where: { code: 'gest' },
      update: {},
      create: { code: 'gest', libelle: 'Gestionnaire' },
    });

    const hash = await passwordService.hash(MOT_DE_PASSE);
    emailGestionnaire = emailUnique();
    const utilisateur = await prisma.utilisateur.create({
      data: {
        email: emailGestionnaire,
        nom: 'Gestionnaire',
        prenom: 'Test',
        roleId: role.id,
        motDePasseHash: hash,
        estActif: true,
      },
    });
    idGestionnaire = utilisateur.id;
    idsACleaner.push(idGestionnaire);
  });

  afterAll(async () => {
    for (const id of idsACleaner) {
      await prisma.journalAudit.deleteMany({ where: { utilisateurId: id } });
      await prisma.sessionRefresh.deleteMany({ where: { utilisateurId: id } });
      await prisma.utilisateur.deleteMany({ where: { id } });
    }
    await prisma.utilisateur.deleteMany({
      where: {
        email: {
          in: ['gestionnaire@takt.test', 'inactif@takt.test'],
        },
      },
    });
    await prisma?.$disconnect();
    await application?.close();
    rmSync(DOSSIER_CLES, { recursive: true, force: true });
  });

  function extraireRefreshToken(reponse: request.Response): string | undefined {
    const setCookie = reponse.headers['set-cookie'];
    if (!setCookie) {
      return undefined;
    }
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
    for (const cookie of cookies) {
      const correspondance = cookie.match(/(?:^|;\s*)refreshToken=([^;]*)/);
      if (correspondance?.[1]) {
        return correspondance[1];
      }
    }
    return undefined;
  }

  async function extractRefreshClaims(refreshToken: string): Promise<{ familyId: string }> {
    const charge = JSON.parse(
      Buffer.from(refreshToken.split('.')[1] ?? '', 'base64url').toString('utf8'),
    ) as { familyId?: string };
    expect(charge.familyId).toBeTypeOf('string');
    return { familyId: charge.familyId! };
  }

  async function obtenirRefreshToken(): Promise<string> {
    const reponse = await agent
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '192.0.2.10')
      .send({ email: emailGestionnaire, motDePasse: MOT_DE_PASSE })
      .expect(200);
    const token = extraireRefreshToken(reponse);
    expect(token).toBeDefined();
    return token!;
  }

  it('connecte un utilisateur, émet access + refresh dans un cookie HttpOnly (pas de refreshToken dans le corps)', async () => {
    const reponse = await agent
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '192.0.2.11')
      .send({ email: emailGestionnaire, motDePasse: MOT_DE_PASSE })
      .expect(200);

    expect(reponse.body.error).toBeNull();
    expect(reponse.body.data.accessToken).toBeTypeOf('string');
    expect(reponse.body.data.refreshToken).toBeUndefined(); // GG-17 : jamais dans le corps

    const cookie = extraireRefreshToken(reponse);
    expect(cookie).toBeDefined();

    const setCookie = reponse.headers['set-cookie'];
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
    const cookieRefresh = cookies.find((c) => c.startsWith('refreshToken='));
    expect(cookieRefresh).toBeDefined();
    expect(cookieRefresh).toContain('HttpOnly');
    expect(cookieRefresh).toContain('Secure');
    expect(cookieRefresh).toContain('SameSite=Strict');
  });

  it('rejette des identifiants invalides (401, sans distinction de cause)', async () => {
    const reponse = await agent
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '192.0.2.13')
      .send({ email: 'inconnu@takt.test', motDePasse: MOT_DE_PASSE })
      .expect(401);

    expect(reponse.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejette un compte inactif (401, sans distinguer de la cause)', async () => {
    const passwordService = application.get(PasswordService);
    const emailInactif = emailUnique();
    const roleGest = await prisma.role.findUnique({ where: { code: 'gest' } });
    const inactif = await prisma.utilisateur.create({
      data: {
        email: emailInactif,
        nom: 'Inactif',
        prenom: 'Test',
        roleId: roleGest!.id,
        motDePasseHash: await passwordService.hash('x'),
        estActif: false,
      },
    });
    idsACleaner.push(inactif.id);

    const reponse = await agent
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '192.0.2.12')
      .send({ email: emailInactif, motDePasse: MOT_DE_PASSE })
      .expect(401);

    expect(reponse.body.error.code).toBe('UNAUTHORIZED');
  });

  it('applique le rate limiting par utilisateur après 5 échecs sur 15 min', async () => {
    const emailRate = `rate-${Date.now()}@takt.test`;
    const ipRate = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
    for (let i = 0; i < 5; i++) {
      await agent
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', ipRate)
        .send({ email: emailRate, motDePasse: 'faux' })
        .expect(401);
    }
    const reponse = await agent
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ipRate)
      .send({ email: emailRate, motDePasse: 'faux' })
      .expect(429);

    expect(reponse.body.error.code).toBe('RATE_LIMITED');
  });

  it('applique le rate limiting par IP après 10 échecs sur 15 min', async () => {
    const ipRate = '203.0.113.42';
    for (let i = 0; i < 10; i++) {
      await agent
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', ipRate)
        .send({ email: `rate-ip-${Date.now()}-${i}@takt.test`, motDePasse: 'faux' })
        .expect(401);
    }
    const reponse = await agent
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ipRate)
      .send({ email: `rate-ip-${Date.now()}-final@takt.test`, motDePasse: 'faux' })
      .expect(429);

    expect(reponse.body.error.code).toBe('RATE_LIMITED');
  });
  it('rafraîchit les jetons (rotation du refresh) : nouveau accessToken, nouveau cookie, pas de refreshToken dans le corps', async () => {
    const refreshToken = await obtenirRefreshToken();

    const reponse = await agent
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refreshToken=${refreshToken}`)
      .send({})
      .expect(200);

    expect(reponse.body.error).toBeNull();
    expect(reponse.body.data.accessToken).toBeTypeOf('string');
    expect(reponse.body.data.refreshToken).toBeUndefined(); // GG-17

    const nouveauCookie = extraireRefreshToken(reponse);
    expect(nouveauCookie).toBeDefined();
    expect(nouveauCookie).not.toBe(refreshToken); // rotation : nouveau jti

    const journal = await prisma.journalAudit.findFirst({
      where: { action: 'REFRESH', utilisateurId: idGestionnaire },
    });
    expect(journal).toBeDefined();
  });

  it('accepte le rafraîchissement par cookie HttpOnly seul (pas de corps requis)', async () => {
    const refreshToken = await obtenirRefreshToken();

    const reponse = await agent
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refreshToken=${refreshToken}`)
      .send({})
      .expect(200);

    expect(reponse.body.error).toBeNull();
    expect(reponse.body.data.accessToken).toBeTypeOf('string');
  });

  it('rejette un refresh token déjà consommé et révoque toute la famille', async () => {
    const refreshToken = await obtenirRefreshToken();

    const rotation = await agent
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refreshToken=${refreshToken}`)
      .send({})
      .expect(200);
    const nouveauRefreshToken = extraireRefreshToken(rotation);
    expect(nouveauRefreshToken).toBeDefined();

    const reponse = await agent
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refreshToken=${refreshToken}`)
      .send({})
      .expect(401);

    expect(reponse.body.error.code).toBe('UNAUTHORIZED');

    const reponseNouveau = await agent
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refreshToken=${nouveauRefreshToken}`)
      .send({})
      .expect(401);
    expect(reponseNouveau.body.error.code).toBe('UNAUTHORIZED');
  });

  it('n’autorise qu’un seul renouvellement concurrent et révoque la famille au rejeu', async () => {
    const refreshToken = await obtenirRefreshToken();

    const [premier, second] = await Promise.all([
      agent
        .post('/api/v1/auth/refresh')
        .set('Cookie', `refreshToken=${refreshToken}`)
        .send({}),
      agent
        .post('/api/v1/auth/refresh')
        .set('Cookie', `refreshToken=${refreshToken}`)
        .send({}),
    ]);

    const statuts = [premier.status, second.status].sort();
    expect(statuts).toEqual([200, 401]);

    const sessions = await prisma.sessionRefresh.findMany({
      where: { familyId: (await extractRefreshClaims(refreshToken)).familyId },
    });
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.every((session) => session.estRevoque)).toBe(true);
  });

  it('refuse un refresh token transmis uniquement dans le corps JSON', async () => {
    const refreshToken = await obtenirRefreshToken();

    // Le corps JSON du renouvellement est strict (GG-17) : toute propriété
    // transmise est rejetée par la validation Zod avant le traitement.
    const reponse = await agent
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(400);

    expect(reponse.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('refuse le renouvellement après désactivation du compte et révoque ses sessions', async () => {
    const emailDesactive = emailUnique();
    const roleGest = await prisma.role.findUnique({ where: { code: 'gest' } });
    const passwordService = application.get(PasswordService);
    const utilisateur = await prisma.utilisateur.create({
      data: {
        email: emailDesactive,
        nom: 'Désactivé',
        prenom: 'Test',
        roleId: roleGest!.id,
        motDePasseHash: await passwordService.hash(MOT_DE_PASSE),
        estActif: true,
      },
    });
    idsACleaner.push(utilisateur.id);

    const reponseLogin = await agent
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '192.0.2.77')
      .send({ email: emailDesactive, motDePasse: MOT_DE_PASSE })
      .expect(200);
    const refreshToken = extraireRefreshToken(reponseLogin);
    expect(refreshToken).toBeDefined();

    await prisma.utilisateur.update({
      where: { id: utilisateur.id },
      data: { estActif: false },
    });

    const reponse = await agent
      .post('/api/v1/auth/refresh')
      .set('X-Forwarded-For', '192.0.2.77')
      .set('Cookie', `refreshToken=${refreshToken}`)
      .send({})
      .expect(401);

    expect(reponse.body.error.code).toBe('UNAUTHORIZED');
    const sessions = await prisma.sessionRefresh.findMany({
      where: { utilisateurId: utilisateur.id },
    });
    expect(sessions.every((session) => session.estRevoque)).toBe(true);
  });

  it('révoque la famille au logout et refuse tout refresh ultérieur', async () => {
    const refreshToken = await obtenirRefreshToken();

    await agent
      .post('/api/v1/auth/logout')
      .set('Cookie', `refreshToken=${refreshToken}`)
      .send({})
      .expect(200);

    const journal = await prisma.journalAudit.findFirst({
      where: { action: 'LOGOUT', utilisateurId: idGestionnaire },
    });
    expect(journal).toBeDefined();

    const reponse = await agent
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refreshToken=${refreshToken}`)
      .send({})
      .expect(401);

    expect(reponse.body.error.code).toBe('UNAUTHORIZED');
  });

  it('révoque la famille par cookie seul, efface le cookie et refuse le refresh ultérieur', async () => {
    const refreshToken = await obtenirRefreshToken();

    const reponseLogout = await agent
      .post('/api/v1/auth/logout')
      .set('Cookie', `refreshToken=${refreshToken}`)
      .send({})
      .expect(200);

    const setCookie = reponseLogout.headers['set-cookie'];
    const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
    const cookieEfface = cookies.find((cookie) => cookie.startsWith('refreshToken='));
    expect(cookieEfface).toBeDefined();
    expect(cookieEfface).toMatch(/refreshToken=;/);

    const journal = await prisma.journalAudit.findFirst({
      where: { action: 'LOGOUT', utilisateurId: idGestionnaire },
    });
    expect(journal).toBeDefined();

    const reponseRefresh = await agent
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refreshToken=${refreshToken}`)
      .send({})
      .expect(401);

    expect(reponseRefresh.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejette un refresh token invalide (401)', async () => {
    const reponse = await agent
      .post('/api/v1/auth/refresh')
      .set('Cookie', 'refreshToken=jeton.invalide')
      .send({})
      .expect(401);

    expect(reponse.body.error.code).toBe('UNAUTHORIZED');
  });
});
