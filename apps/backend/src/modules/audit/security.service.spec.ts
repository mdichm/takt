// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@takt/db';
import { SecurityEventService } from './security';
import { ISecurityEventEmitter } from '../common/di/security-event.token';
import { TypeEvenementSecurite } from '@takt/contracts';

const utilisateurId = '11111111-1111-1111-1111-111111111111';

function creerPrismaMock(entreeCree: { id: string } = { id: 'evt-1' }) {
  return {
    securityEvent: {
      create: vi.fn().mockResolvedValue(entreeCree),
    },
  } as unknown as PrismaClient;
}

function creerConfigMock(): ConfigService {
  return { get: vi.fn() } as unknown as ConfigService;
}

describe('SecurityEventService (TAKT-L10-06)', () => {
  let prisma: ReturnType<typeof creerPrismaMock>;
  let config: ConfigService;
  let service: SecurityEventService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = creerPrismaMock();
    config = creerConfigMock();
    service = new SecurityEventService(prisma, config);
    // pas de pg-boss par défaut (fail-safe)
    // any-justify: boss est un champ privé initialisé par onModuleInit ; on le remplace
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service as any).boss = null;
  });

  it('écrit directement en fail-safe quand pg-boss est absent', async () => {
    const id = await service.enregistrer('LOGIN_FAILED', { ip: '10.0.0.1' });

    expect(prisma.securityEvent.create).toHaveBeenCalledTimes(1);
    expect(prisma.securityEvent.create).toHaveBeenCalledWith({
      data: {
        type: 'LOGIN_FAILED',
        utilisateurId: null,
        ip: '10.0.0.1',
        userAgent: null,
        details: {},
      },
    });
    expect(id).toBe('evt-1');
  });

  it('écrit directement quand pg-boss leve une erreur (fail-safe)', async () => {
    // any-justify: boss est un champ privé
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service as any).boss = {
      send: vi.fn().mockRejectedValue(new Error('connexion refusee')),
    };

    const id = await service.enregistrer('LOGIN_SUCCESS', {
      utilisateurId,
      ip: '10.0.0.2',
      userAgent: 'Mozilla/5.0',
      details: { tentative: 1 },
    });

    // any-justify: boss est un champ privé
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((service as any).boss.send).toHaveBeenCalledTimes(1);
    expect(prisma.securityEvent.create).toHaveBeenCalledTimes(1);
    expect(prisma.securityEvent.create).toHaveBeenCalledWith({
      data: {
        type: 'LOGIN_SUCCESS',
        utilisateurId,
        ip: '10.0.0.2',
        userAgent: 'Mozilla/5.0',
        details: { tentative: 1 },
      },
    });
    expect(id).toBe('evt-1');
  });

  it('enfile sur pg-boss quand il est disponible', async () => {
    // any-justify: boss est un champ privé
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (service as any).boss = { send: vi.fn().mockResolvedValue('job-42') };

    const id = await service.enregistrer('FORCE_LOCK_RELEASE', {
      utilisateurId,
      ip: '10.0.0.3',
      details: { bailId: 'bail-1' },
    });

    // any-justify: boss est un champ privé
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((service as any).boss.send).toHaveBeenCalledTimes(1);
    // any-justify: boss est un champ privé
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((service as any).boss.send).toHaveBeenCalledWith(
      'security.event',
      {
        type: 'FORCE_LOCK_RELEASE',
        utilisateurId,
        ip: '10.0.0.3',
        userAgent: null,
        details: { bailId: 'bail-1' },
      },
      { retryLimit: 2, retryBackoff: true, expireInSeconds: 3600 },
    );
    expect(prisma.securityEvent.create).not.toHaveBeenCalled();
    expect(id).toBe('job-42');
  });

  it('accepte les 6 types fermes du contrat', async () => {
    const types: TypeEvenementSecurite[] = [
      'LOGIN_FAILED',
      'LOGIN_SUCCESS',
      'PASSWORD_CHANGED',
      'ROLE_CHANGED',
      'FORCE_LOCK_RELEASE',
      'EXPORT_DOWNLOAD',
    ];

    for (const type of types) {
      await service.enregistrer(type, {});
      expect(prisma.securityEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ type }) }),
      );
    }

    expect(prisma.securityEvent.create).toHaveBeenCalledTimes(types.length);
  });

  it('implémente ISecurityEventEmitter', () => {
    const emitter: ISecurityEventEmitter = service;
    expect(typeof emitter.enregistrer).toBe('function');
  });
});
