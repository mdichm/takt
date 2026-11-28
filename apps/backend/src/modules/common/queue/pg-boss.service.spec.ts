// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { PgBossService } from './pg-boss.service';

const DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/takt_test';

function creerConfig(): ConfigService {
  return {
    get: vi.fn((key: string) => {
      if (key === 'PGBOSS_DATABASE_URL' || key === 'DATABASE_URL') {
        return DATABASE_URL;
      }
      return undefined;
    }),
  } as unknown as ConfigService;
}

function creerBossMock() {
  const boss = {
    start: vi.fn().mockResolvedValue(undefined),
    createQueue: vi.fn().mockResolvedValue(undefined),
    send: vi.fn().mockResolvedValue('job-123'),
    stop: vi.fn().mockResolvedValue(undefined),
  };
  return boss;
}

describe('PgBossService', () => {
  let service: PgBossService;
  let config: ConfigService;
  // any-justify: sauvegarde de la fonction globale `import` (dynamique ESM) pour restauration après les tests
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let importOriginal: any;

  beforeEach(() => {
    config = creerConfig();
    service = new PgBossService(config);
    // any-justify: sauvegarde de la fonction globale `import` (dynamique ESM)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    importOriginal = (globalThis as any)['import'];
    // @ts-expect-overriding - on mock l'import dynamique pour les tests
    // any-justify: mock de l'import dynamique ESM pour les tests
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any)['import'] = vi.fn();
  });

  afterEach(() => {
    // any-justify: restauration de la fonction globale `import`
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any)['import'] = importOriginal;
    vi.restoreAllMocks();
  });

  it('estPret est true après injection d’un boss initialisé', async () => {
    const boss = creerBossMock();
    // any-justify: injection directe pour tester l’état prêt sans import dynamique
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service as any).boss = boss;

    expect(service.estPret).toBe(true);
  });

  it('envoie un job et retourne l’ID', async () => {
    const boss = creerBossMock();
    // any-justify: injection directe de boss pour tester envoyer indépendamment
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service as any).boss = boss;

    const id = await service.envoyer('export.xlsx', { versionId: 'v1' });

    expect(boss.send).toHaveBeenCalledWith(
      'export.xlsx',
      { versionId: 'v1' },
      expect.objectContaining({ retryLimit: 2 }),
    );
    expect(id).toBe('job-123');
  });

  it('en mode test (NODE_ENV=test), ne tente pas de se connecter', async () => {
    const ancien = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';

    const boss = creerBossMock();
    const importSpied = vi.fn().mockResolvedValue({ PgBoss: class {
      constructor() {}
      start = boss.start;
      createQueue = boss.createQueue;
      stop = boss.stop;
      send = boss.send;
    } });
    // @ts-expect-overriding
    // any-justify: mock de l'import dynamique ESM pour les tests
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any)['import'] = importSpied;

    await service.initialiser(['export.xlsx']);

    expect(importSpied).not.toHaveBeenCalled();
    expect(boss.start).not.toHaveBeenCalled();

    process.env.NODE_ENV = ancien;
  });

  it('sans pg-boss disponible, envoie retourne une chaîne vide et loggue un avertissement', async () => {
    const loggerWarn = vi.spyOn(
      // any-justify: accès au logger privé pour le test unitaire
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (service as any).logger,
      'warn',
    ).mockImplementation(() => {});
    const id = await service.envoyer('export.xlsx', { versionId: 'v1' });
    expect(id).toBe('');
    expect(loggerWarn).toHaveBeenCalled();
  });
});
