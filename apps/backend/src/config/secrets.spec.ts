// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Tests unitaires de la résolution des secrets (*_FILE)
// Fichier : apps/backend/src/config/secrets.spec.ts
// Ticket : TAKT-L11-03
// ============================================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readSecret, resoudreSecrets } from './secrets';
import { readFileSync } from 'fs';

const ENV_BACKUP = { ...process.env };

const VARIABLES_SECRETS = [
  'DATABASE_URL',
  'POSTGRES_PASSWORD',
  'SMTP_PASSWORD',
  'PGBACKREST_S3_KEY',
  'PGBACKREST_S3_SECRET',
  'GRAFANA_ADMIN_PASSWORD',
];

beforeEach(() => {
  process.env = { ...ENV_BACKUP };
  for (const key of Object.keys(process.env)) {
    if (VARIABLES_SECRETS.includes(key) || key.endsWith('_FILE')) {
      delete process.env[key];
    }
  }
});

afterEach(() => {
  process.env = ENV_BACKUP;
});

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    readFileSync: vi.fn(actual.readFileSync),
  };
});

describe('readSecret', () => {
  it('retourne la valeur directe de la variable d\'environnement (trim + BOM)', () => {
    process.env.DATABASE_URL = '\uFEFFpostgresql://takt:takt@localhost:5432/takt  ';
    expect(readSecret('DATABASE_URL')).toBe('postgresql://takt:takt@localhost:5432/takt');
  });

  it('privilégie NOM_FILE sur NOM', () => {
    process.env.DATABASE_URL = 'directe';
    process.env.DATABASE_URL_FILE = '/tmp/fichier-secret';
    vi.mocked(readFileSync).mockReturnValue('depuis-fichier');
    expect(readSecret('DATABASE_URL')).toBe('depuis-fichier');
    expect(vi.mocked(readFileSync)).toHaveBeenCalledWith('/tmp/fichier-secret', 'utf8');
  });

  it('retourne undefined si ni NOM_FILE ni NOM n\'est defini', () => {
    expect(readSecret('DATABASE_URL')).toBeUndefined();
  });

  it('lève une erreur si le fichier NOM_FILE est illisible', () => {
    process.env.DATABASE_URL_FILE = '/tmp/inexistant';
    vi.mocked(readFileSync).mockImplementation(() => {
      throw Object.assign(new Error('no such file'), { code: 'ENOENT' });
    });
    expect(() => readSecret('DATABASE_URL')).toThrowError(/DATABASE_URL/);
    expect(() => readSecret('DATABASE_URL')).toThrowError(/\/tmp\/inexistant/);
  });

  it('ne journalise aucune valeur de secret dans le message d\'erreur', () => {
    process.env.DATABASE_URL_FILE = '/tmp/inexistant';
    vi.mocked(readFileSync).mockImplementation(() => {
      throw Object.assign(new Error('no such file'), { code: 'ENOENT' });
    });
    let message = '';
    try {
      readSecret('DATABASE_URL');
    } catch (error: unknown) {
      message = error instanceof Error ? error.message : '';
    }
    expect(message).not.toContain('postgresql');
    expect(message).not.toContain('takt');
    expect(message).toContain('DATABASE_URL');
  });

  it('nettoie le BOM et les retours à la ligne du fichier', () => {
    process.env.POSTGRES_PASSWORD_FILE = '/tmp/pwd';
    vi.mocked(readFileSync).mockReturnValue('\uFEFFmon-mot-de-passe\n');
    expect(readSecret('POSTGRES_PASSWORD')).toBe('mon-mot-de-passe');
  });
});

describe('resoudreSecrets', () => {
  it('conserve les variables non sensibles telles quelles', () => {
    process.env.NODE_ENV = 'production';
    process.env.PORT = '3000';
    const resolu = resoudreSecrets(process.env as Record<string, string | undefined>);
    expect(resolu.NODE_ENV).toBe('production');
    expect(resolu.PORT).toBe('3000');
  });

  it('résout une variable sensible via NOM_FILE', () => {
    process.env.DATABASE_URL = 'ignored-direct';
    process.env.DATABASE_URL_FILE = '/tmp/db-url';
    vi.mocked(readFileSync).mockReturnValue('postgresql://takt:secret@db:5432/takt');
    const resolu = resoudreSecrets(process.env as Record<string, string | undefined>);
    expect(resolu.DATABASE_URL).toBe('postgresql://takt:secret@db:5432/takt');
  });

  it('résout une variable sensible via NOM (fallback)', () => {
    process.env.SMTP_PASSWORD = 'mon-smtp-pwd';
    const resolu = resoudreSecrets(process.env as Record<string, string | undefined>);
    expect(resolu.SMTP_PASSWORD).toBe('mon-smtp-pwd');
  });

  it('ignore les variables absentes sans lever d\'erreur', () => {
    const resolu = resoudreSecrets({});
    expect(resolu).toEqual({});
  });

  it('ne mute pas l\'objet d\'origine', () => {
    const entree = { DATABASE_URL: 'url-directe' };
    const copie = { ...entree };
    resoudreSecrets(entree as Record<string, string | undefined>);
    expect(entree).toEqual(copie);
  });
});
