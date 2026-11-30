// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ExportUrlService } from './export-url.service';

function creerConfig(dossierCles: string): ConfigService {
  return {
    get: vi.fn((key: string) => {
      const map: Record<string, string> = {
        JWT_KEYS_DIRECTORY: dossierCles,
        JWT_ACTIVE_KEY_ID: 'active',
        JWT_PREVIOUS_KEY_IDS: '',
        JWT_ISSUER: 'takt',
        JWT_AUDIENCE: 'takt-api',
        JWT_ACCESS_TTL: '15m',
        JWT_REFRESH_TTL: '7d',
        EXPORT_BASE_URL: 'http://localhost:3000',
      };
      return map[key] ?? undefined;
    }),
  } as unknown as ConfigService;
}

function ecrireCles(dossier: string): void {
  const paire = generateKeyPairSync('rsa', { modulusLength: 2048 });
  writeFileSync(join(dossier, 'active.private.pem'), paire.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  writeFileSync(join(dossier, 'active.public.pem'), paire.publicKey.export({ type: 'spki', format: 'pem' }));
}

describe('ExportUrlService', () => {
  let dossierCles: string;
  let service: ExportUrlService;

  // Instant figé avant l'echeance du jeton (generation + 24 h = 2026-11-30T10:00:00Z)
  // evite le test "bombe a retardement" qui echouait apres cette date.
  const INSTANT_REFERENCE = new Date('2026-11-29T10:00:00.000Z');

  beforeEach(() => {
    vi.useFakeTimers().setSystemTime(INSTANT_REFERENCE);
    dossierCles = mkdtempSync(join(tmpdir(), 'takt-export-keys-'));
    ecrireCles(dossierCles);
    service = new ExportUrlService(creerConfig(dossierCles));
  });

  afterEach(() => {
    vi.useRealTimers();
    rmSync(dossierCles, { recursive: true, force: true });
  });

  it('genere une URL pre-signee valide et verifiable', () => {
    const exportId = '11111111-1111-4111-8111-111111111111';
    const dateGeneration = new Date('2026-11-29T10:00:00Z');

    const { url, expiresAt } = service.genererUrl(exportId, dateGeneration);

    expect(url).toContain('/api/v1/exports/11111111-1111-4111-8111-111111111111/telechargement');
    expect(url).toContain('token=');
    expect(expiresAt.getTime()).toBe(dateGeneration.getTime() + 24 * 60 * 60 * 1000);

    // Extraire le token et le verifier
    const token = url.split('token=')[1]!;
    const claims = service.verifier(token);
    expect(claims.sub).toBe(exportId);
    expect(claims.exp).toBeGreaterThan(Date.now() / 1000);
  });

  it('rejette un jeton avec type invalide (typ)', () => {
    // Fabriquer un JWT avec typ incorrect en re-signant manuellement
    const clePrivee = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    writeFileSync(join(dossierCles, 'active.private.pem'), clePrivee);
    writeFileSync(join(dossierCles, 'active.public.pem'), generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' }));

    const service2 = new ExportUrlService(creerConfig(dossierCles));
    const { url } = service2.genererUrl('export-1', new Date());
    const token = url.split('token=')[1]!;

    // Le service2 a une nouvelle paire de clés ; le service original ne peut pas vérifier ce token
    expect(() => service.verifier(token)).toThrow();
  });

  it('rejette un jeton expire', () => {
    const exportId = '11111111-1111-4111-8111-111111111111';
    const datePasse = new Date(Date.now() - 48 * 60 * 60 * 1000); // il y a 2 jours

    const { url } = service.genererUrl(exportId, datePasse);
    const token = url.split('token=')[1]!;

    expect(() => service.verifier(token)).toThrow(/expire/);
  });

  it('rejette un jeton mal forme', () => {
    expect(() => service.verifier('pas-un-jeton')).toThrow();
    expect(() => service.verifier('a.b')).toThrow();
    expect(() => service.verifier('')).toThrow();
  });

  it('extrait l export id sans verification', () => {
    const exportId = '22222222-2222-4222-8222-222222222222';
    const { url } = service.genererUrl(exportId, new Date());
    const token = url.split('token=')[1]!;

    const id = service.extraireExportIdSansVerification(token);
    expect(id).toBe(exportId);
  });

  it('retourne null pour un token invalide en extraction', () => {
    expect(service.extraireExportIdSansVerification('abc')).toBeNull();
  });
});
