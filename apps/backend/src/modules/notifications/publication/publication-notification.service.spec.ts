// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { PrismaClient } from '@takt/db';
import { EventsHubService } from '../../events/events-hub.service';
import { PgBossService } from '../../common/queue/pg-boss.service';
import { type INotificationPublication } from '../../common/di/notification-publication.token';
import { PublicationNotificationService } from './publication-notification.service';

const VERSION_ID = '88888888-8888-8888-8888-888888888888';
const UTILISATEUR_ID = '11111111-1111-4111-8111-111111111111';
const SEMESTRE_ID = '22222222-2222-2222-2222-222222222222';
const ANNEE_ID = '33333333-3333-3333-3333-333333333333';

function creerPrismaMock() {
  const partiesPrenantes = [
    { id: 'gest-1' },
    { id: 'dir-1' },
    { id: 'rdep-1' },
  ];
  const createNotification = vi.fn().mockImplementation(
    // any-justify: mock de Prisma notification.create, data est un objet littéral de test
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (data: any) => ({
      id: `notif-${data.utilisateurId}`,
      ...data,
    }),
  );
  return {
    utilisateur: { findMany: vi.fn().mockResolvedValue(partiesPrenantes) },
    notification: { create: createNotification },
  } as unknown as PrismaClient;
}

function creerEventsHubMock() {
  return {
    publier: vi.fn(),
    nombreClients: vi.fn().mockReturnValue(0),
  } as unknown as EventsHubService;
}

function creerPgBossServiceMock() {
  return {
    envoyer: vi.fn().mockResolvedValue('job-email'),
  } as unknown as PgBossService;
}

describe('PublicationNotificationService (TAKT-L10-01)', () => {
  let prisma: ReturnType<typeof creerPrismaMock>;
  let eventsHub: ReturnType<typeof creerEventsHubMock>;
  let pgBossService: ReturnType<typeof creerPgBossServiceMock>;
  let service: PublicationNotificationService;

  beforeEach(() => {
    prisma = creerPrismaMock();
    eventsHub = creerEventsHubMock();
    pgBossService = creerPgBossServiceMock();
    service = new PublicationNotificationService(
      // any-justify: mock PrismaClient dans les tests unitaires
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      prisma as any,
      eventsHub,
      pgBossService,
    );
  });

  it('notifie toutes les parties prenantes (gest, dir, rdep) + SSE', async () => {
    const date = new Date('2026-06-15T10:00:00.000Z');
    const { notificationIds } = await service.publier(
      VERSION_ID,
      UTILISATEUR_ID,
      SEMESTRE_ID,
      ANNEE_ID,
      date,
    );

    expect(notificationIds.length).toBe(3);
    expect(prisma.notification.create).toHaveBeenCalledTimes(3);

    // 2 SSE par destinataire (notification + version.published)
    expect(eventsHub.publier).toHaveBeenCalledTimes(6);
    expect(eventsHub.publier).toHaveBeenCalledWith(
      'gest-1',
      expect.objectContaining({ type: 'notification' }),
    );
    expect(eventsHub.publier).toHaveBeenCalledWith(
      'gest-1',
      expect.objectContaining({ type: 'version.published', versionId: VERSION_ID }),
    );
  });

  it('enfile 1 job email.send', async () => {
    const date = new Date('2026-06-15T10:00:00.000Z');
    await service.publier(
      VERSION_ID,
      UTILISATEUR_ID,
      SEMESTRE_ID,
      ANNEE_ID,
      date,
    );

    expect(pgBossService.envoyer).toHaveBeenCalledWith(
      'email.send',
      expect.objectContaining({
        versionId: VERSION_ID,
        utilisateurId: UTILISATEUR_ID,
        semestreId: SEMESTRE_ID,
        anneeId: ANNEE_ID,
      }),
    );
  });

  it('implémente INotificationPublication', () => {
    const serviceToken: INotificationPublication = service;
    expect(typeof serviceToken.publier).toBe('function');
  });
});
