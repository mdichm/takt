// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { generateKeyPairSync } from 'node:crypto';
import { join } from 'node:path';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, Reflector } from '@nestjs/core';
import { AllExceptionsFilter } from '../common/http/all-exceptions.filter';
import { ResponseEnvelopeInterceptor } from '../common/http/response-envelope.interceptor';
import { ZodValidationInterceptor } from '../common/pipes/zod-validation.interceptor';
import { Test, TestingModule } from '@nestjs/testing';
import request, { Agent } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerPrismaClient } from '@takt/db';
import { PRISMA } from '../common/di/prisma.token';
import { SECURITY_EVENT } from '../common/di/security-event.token';
import { hash as hacherArgon2 } from 'argon2';
import { ExportsController } from './exports.controller';
import { ExportDownloadController } from './export-download.controller';
import { ExportsService } from './exports.service';
import type { ExportQueueService } from './export-queue.service';
import type { ExportXlsxService } from './xlsx/export-xlsx.service';
import type { ExportPdfService } from './pdf/export-pdf.service';
import type { ExportIcsService } from './ics/export-ics.service';
import { ExportUrlService } from './export-url.service';
import { STOCKAGE_FICHIERS } from '../common/di/stockage-fichiers.token';
import { VERIFICATEUR_JWT } from '../common/guards/jwt-verificateur.interface';

const DOSSIER_CLES = mkdtempSync(join(tmpdir(), 'takt-export-test-jwt-'));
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
  PGBOSS_DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/takt_test',
  JWT_KEYS_DIRECTORY: DOSSIER_CLES,
  JWT_ACTIVE_KEY_ID: 'active',
  JWT_PREVIOUS_KEY_IDS: '',
  JWT_ISSUER: 'takt-test',
  JWT_AUDIENCE: 'takt-api',
  JWT_ACCESS_TTL: '15m',
  JWT_REFRESH_TTL: '7d',
};

let application: INestApplication;
let prisma: ReturnType<typeof creerPrismaClient>;
let agent: Agent;
let accessToken: string;
let idUtilisateur: string;
let idVersionPubliee: string;
let idExport: string;
let moduleRef: TestingModule;
const idsACleaner: string[] = [];

const emailUnique = () => `takt-export-${Date.now()}-${Math.random().toString(36).slice(2)}@takt.test`;

describe('POST /api/v1/exports + GET /api/v1/exports/:id/telechargement (TAKT-L10-02)', () => {
  beforeAll(async () => {
    const prismaClient = creerPrismaClient(process.env.DATABASE_URL!);
    const exportsService = new ExportsService(
      prismaClient,
      { enfilerExportXlsx: () => Promise.resolve('job-test'), enfilerExportIcs: () => Promise.resolve('job-ics') } as unknown as ExportQueueService,
      { calculerStatut: () => 'en_cours' as const } as unknown as ExportXlsxService,
      { generer: () => Promise.resolve({ url: '', expiresAt: new Date(), tailleOctets: 0, statut: 'pret' }) } as unknown as ExportPdfService,
      { generer: () => Promise.resolve({ url: '', expiresAt: new Date(), tailleOctets: 0, statut: 'pret' }), calculerStatut: () => 'en_cours' as const } as unknown as ExportIcsService,
    );

    moduleRef = await Test.createTestingModule({
      controllers: [ExportsController, ExportDownloadController],
      providers: [
        Reflector,
        { provide: APP_INTERCEPTOR, useClass: ZodValidationInterceptor },
        { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        { provide: PRISMA, useValue: prismaClient },
        { provide: ExportsService, useValue: exportsService },
        { provide: ExportUrlService, useValue: {
          genererUrl: (_exportId: string, dateGeneration: Date) => ({
            url: `http://localhost:3000/api/v1/exports/${_exportId}/telechargement?token=fake-token-${_exportId}`,
            expiresAt: new Date(dateGeneration.getTime() + 24 * 60 * 60 * 1000),
          }),
          verifier: (token: string) => {
            const match = token.match(/^fake-token-(.+)$/);
            if (!match) {
              throw new UnauthorizedException('Jeton d’export mal formé');
            }
            return { sub: match[1], exp: Math.floor(Date.now() / 1000) + 86400 };
          },
        } },
        { provide: STOCKAGE_FICHIERS, useValue: { lire: () => Promise.resolve({ donnees: new Uint8Array(), typeMime: 'application/octet-stream' }) } },
        { provide: VERIFICATEUR_JWT, useValue: {
          verifier: () => ({ sub: idUtilisateur ?? 'test-user', role: 'gest', departementIds: [] }),
        } },
        { provide: SECURITY_EVENT, useValue: { enregistrer: () => {} } },
      ],
    }).compile();
    application = moduleRef.createNestApplication();
    application.setGlobalPrefix('api/v1');
    await application.init();

    prisma = prismaClient;
    agent = request.agent(application.getHttpServer());

    accessToken = 'test-access-token';

    // --- Créer rôle gest ---
    const role = await prisma.role.upsert({
      where: { code: 'gest' },
      update: {},
      create: { code: 'gest', libelle: 'Gestionnaire' },
    });

    // --- Créer utilisateur gest avec mot de passe ---
    const hash = await hacherArgon2('MotDePasseTest123!');
    const email = emailUnique();
    const utilisateur = await prisma.utilisateur.create({
      data: {
        email,
        nom: 'Export',
        prenom: 'Test',
        roleId: role.id,
        motDePasseHash: hash,
        estActif: true,
      },
    });
    idUtilisateur = utilisateur.id;
    idsACleaner.push(idUtilisateur);

    // --- Créer année universitaire ---
    const annee = await prisma.anneeUniversitaire.create({
      data: {
        libelle: `202${String(Date.now()).slice(-2)}-20${String(Date.now() + 1).slice(-2)}`,
        dateDebut: new Date('2024-09-01T00:00:00Z'),
        dateFin: new Date('2025-08-31T23:59:59Z'),
      },
    });
    idsACleaner.push(annee.id);

    // --- Créer semestre ---
    const semestre = await prisma.semestre.create({
      data: {
        numero: 1,
        anneeUniversitaireId: annee.id,
        dateDebut: new Date('2024-09-01T00:00:00Z'),
        dateFin: new Date('2025-01-31T23:59:59Z'),
      },
    });
    idsACleaner.push(semestre.id);

    // --- Créer version publiée ---
    const version = await prisma.version.create({
      data: {
        anneeId: annee.id,
        semestreId: semestre.id,
        etat: 'publie',
      },
    });
    idVersionPubliee = version.id;
    idsACleaner.push(version.id);
  });

  afterAll(async () => {
    for (const id of idsACleaner) {
      await prisma.journalAudit.deleteMany({ where: { utilisateurId: id } });
      await prisma.sessionRefresh.deleteMany({ where: { utilisateurId: id } });
      await prisma.export.deleteMany({ where: { versionId: id } });
      await prisma.utilisateur.deleteMany({ where: { id } });
    }
    if (idVersionPubliee) {
      await prisma.export.deleteMany({ where: { versionId: idVersionPubliee } });
      await prisma.version.deleteMany({ where: { id: idVersionPubliee } });
    }
    await prisma?.$disconnect();
    await application?.close();
    rmSync(DOSSIER_CLES, { recursive: true, force: true });
  });

  it('crée un export XLSX pour une version publiée (202 Accepted)', async () => {
    const reponse = await agent
      .post('/api/v1/exports')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ versionId: idVersionPubliee, format: 'xlsx' })
      .expect(202);

    expect(reponse.body.error).toBeNull();
    expect(reponse.body.data.exportId).toBeTypeOf('string');
    expect(reponse.body.data.statut).toBe('en_cours');
    idExport = reponse.body.data.exportId;
  });

  it('crée un export ICS pour une version publiée (202 Accepted)', async () => {
    const reponse = await agent
      .post('/api/v1/exports')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ versionId: idVersionPubliee, format: 'ics' })
      .expect(202);

    expect(reponse.body.error).toBeNull();
    expect(reponse.body.data.exportId).toBeTypeOf('string');
    expect(reponse.body.data.statut).toBe('en_cours');
  });

  it('rejette une version non publiée (400)', async () => {
    const annee = await prisma.anneeUniversitaire.create({
      data: {
        libelle: `202${String(Date.now()).slice(-2)}-20${String(Date.now() + 1).slice(-2)}-b`,
        dateDebut: new Date('2024-09-01T00:00:00Z'),
        dateFin: new Date('2025-08-31T23:59:59Z'),
      },
    });
    const semestre = await prisma.semestre.create({
      data: {
        numero: 2,
        anneeUniversitaireId: annee.id,
        dateDebut: new Date('2024-09-01T00:00:00Z'),
        dateFin: new Date('2025-01-31T23:59:59Z'),
      },
    });
    const versionBrouillon = await prisma.version.create({
      data: { anneeId: annee.id, semestreId: semestre.id, etat: 'brouillon' },
    });

    await agent
      .post('/api/v1/exports')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ versionId: versionBrouillon.id, format: 'xlsx' })
      .expect(400);

    await prisma.version.deleteMany({ where: { id: versionBrouillon.id } });
    await prisma.semestre.deleteMany({ where: { id: semestre.id } });
    await prisma.anneeUniversitaire.deleteMany({ where: { id: annee.id } });
  });

  it('rejette une version inexistante (404)', async () => {
    await agent
      .post('/api/v1/exports')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ versionId: '00000000-0000-0000-0000-000000000000', format: 'xlsx' })
      .expect(404);
  });

  it('liste les exports paginée (200)', async () => {
    const reponse = await agent
      .get('/api/v1/exports')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(reponse.body.error).toBeNull();
    expect(reponse.body.data.items).toBeInstanceOf(Array);
    expect(reponse.body.data.meta).toMatchObject({
      page: 1,
      pageSize: 20,
      total: expect.any(Number),
    });
  });

  it('filtre les exports par versionId (200)', async () => {
    const reponse = await agent
      .get('/api/v1/exports')
      .set('Authorization', `Bearer ${accessToken}`)
      .query({ versionId: idVersionPubliee })
      .expect(200);

    expect(reponse.body.error).toBeNull();
    expect(reponse.body.data.items).toBeInstanceOf(Array);
    expect(reponse.body.data.items.some((i: { id: string }) => i.id === idExport)).toBe(true);
  });

  it('refuse le téléchargement avec un token invalide (403)', async () => {
    await agent
      .get(`/api/v1/exports/${idExport}/telechargement`)
      .query({ token: 'jeton.invalide' })
      .expect(403);
  });
});
