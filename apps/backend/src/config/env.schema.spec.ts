// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Tests unitaires du schéma d'environnement
// Fichier : apps/backend/src/config/env.schema.spec.ts
// Ticket : TAKT-L01-03
// ============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { validateEnv, EnvSchema } from './env.schema';
import { readFileSync } from 'fs';

const ENV_BACKUP = { ...process.env };

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    readFileSync: vi.fn(actual.readFileSync),
  };
});

beforeEach(() => {
  process.env = { ...ENV_BACKUP };
  delete process.env.DATABASE_URL;
  delete process.env.DATABASE_URL_FILE;
  delete process.env.PGBOSS_DATABASE_URL;
});

afterEach(() => {
  process.env = ENV_BACKUP;
});

const ENV_VALIDE = {
  DATABASE_URL: 'postgresql://takt:takt@localhost:5432/takt_dev',
  PGBOSS_DATABASE_URL: 'postgresql://takt:takt@localhost:5432/takt_dev',
};

describe('validateEnv', () => {
  it('rejette une configuration vide et liste les variables manquantes', () => {
    expect(() => validateEnv({})).toThrowError(/DATABASE_URL/);
  });

  it('signale explicitement les variables manquantes dans le message', () => {
    let message = '';
    try {
      validateEnv({});
    } catch (error: unknown) {
      message = error instanceof Error ? error.message : '';
    }
    expect(message).toContain('Variables d’environnement manquantes');
    expect(message).toContain('DATABASE_URL');
  });

  it('indique la variable invalide et la raison', () => {
    let message = '';
    try {
      validateEnv({ ...ENV_VALIDE, PORT: 'abc' });
    } catch (error: unknown) {
      message = error instanceof Error ? error.message : '';
    }
    expect(message).toContain('PORT');
  });

  it('accepte une configuration valide et applique les valeurs par défaut', () => {
    const config = validateEnv(ENV_VALIDE);
    expect(config.DATABASE_URL).toBe(ENV_VALIDE.DATABASE_URL);
    expect(config.PORT).toBe(3000);
    expect(config.API_PREFIX).toBe('api/v1');
    expect(config.NODE_ENV).toBe('development');
  });

  it('convertit PORT en nombre', () => {
    expect(validateEnv({ ...ENV_VALIDE, PORT: '8080' }).PORT).toBe(8080);
  });

  it('applique les valeurs RSA par défaut', () => {
    const config = validateEnv(ENV_VALIDE);
    expect(config.JWT_KEYS_DIRECTORY).toBe('/run/secrets/jwt');
    expect(config.JWT_ACTIVE_KEY_ID).toBe('active');
    expect(config.JWT_ISSUER).toBe('takt');
    expect(config.JWT_AUDIENCE).toBe('takt-api');
  });

  it('ne fait confiance à aucun proxy par défaut', () => {
    expect(validateEnv(ENV_VALIDE).TRUST_PROXY_HOPS).toBe(0);
  });

  it('accepte un nombre explicite de proxies de confiance', () => {
    expect(validateEnv({ ...ENV_VALIDE, TRUST_PROXY_HOPS: '2' }).TRUST_PROXY_HOPS).toBe(2);
  });

  it('refuse un nombre négatif ou invalide de proxies de confiance', () => {
    expect(() => validateEnv({ ...ENV_VALIDE, TRUST_PROXY_HOPS: '-1' })).toThrowError(
      /TRUST_PROXY_HOPS/,
    );
    expect(() => validateEnv({ ...ENV_VALIDE, TRUST_PROXY_HOPS: 'beaucoup' })).toThrowError(
      /TRUST_PROXY_HOPS/,
    );
  });

  it('refuse un identifiant de clé JWT vide', () => {
    expect(() => validateEnv({ ...ENV_VALIDE, JWT_ACTIVE_KEY_ID: '' })).toThrowError(
      /JWT_ACTIVE_KEY_ID/,
    );
  });

  it('refuse un NODE_ENV inconnu', () => {
    expect(() => validateEnv({ ...ENV_VALIDE, NODE_ENV: 'productionn' })).toThrowError(/NODE_ENV/);
  });
});

describe('EnvSchema', () => {
  it('expose une enveloppe d’environnement typée', () => {
    const parsed = EnvSchema.safeParse(ENV_VALIDE);
    expect(parsed.success).toBe(true);
  });
});

describe('validateEnv — résolution *_FILE avant validation', () => {
  it('résout DATABASE_URL depuis DATABASE_URL_FILE (fichier Docker secret)', () => {
    process.env.DATABASE_URL_FILE = '/tmp/db-url';
    vi.mocked(readFileSync).mockReturnValue('postgresql://takt:secret@db:5432/takt');
    const config = validateEnv({
      PGBOSS_DATABASE_URL: 'postgresql://takt:secret@db:5432/takt',
    });
    expect(config.DATABASE_URL).toBe('postgresql://takt:secret@db:5432/takt');
    expect(vi.mocked(readFileSync)).toHaveBeenCalledWith('/tmp/db-url', 'utf8');
  });

  it('lève une erreur explicite si le fichier DATABASE_URL_FILE est illisible', () => {
    process.env.DATABASE_URL_FILE = '/tmp/inexistant';
    vi.mocked(readFileSync).mockImplementation(() => {
      throw Object.assign(new Error('no such file'), { code: 'ENOENT' });
    });
    expect(() =>
      validateEnv({ PGBOSS_DATABASE_URL: 'postgresql://takt:takt@localhost:5432/takt' }),
    ).toThrowError(/DATABASE_URL/);
  });
});

