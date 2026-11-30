// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NotificationsService } from './notifications.service';
import { PrismaClient } from '@takt/db';
import { EventsHubService } from '../events/events-hub.service';

const utilisateurId = '11111111-1111-4111-8111-111111111111';

type PrismaNotificationMock = {
  findMany: ReturnType<typeof vi.fn>;
  count: ReturnType<typeof vi.fn>;
  findUnique: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
  updateMany: ReturnType<typeof vi.fn>;
};

type PrismaMock = {
  $transaction: ReturnType<typeof vi.fn>;
  notification: PrismaNotificationMock;
};

type EventsHubMock = {
  publier: ReturnType<typeof vi.fn>;
};

function creerPrismaMock(notifications: unknown[]): PrismaMock {
  return {
    $transaction: vi.fn().mockImplementation(async (appels: Promise<unknown>[]) => {
      return Promise.all(appels);
    }),
    notification: {
      findMany: vi.fn().mockResolvedValue(notifications),
      count: vi.fn().mockResolvedValue(notifications.length),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: notifications.length }),
    },
  };
}

function creerEventsHubMock(): EventsHubMock {
  return {
    publier: vi.fn(),
  };
}

describe('NotificationsService (TAKT-L10-05)', () => {
  let service: NotificationsService;
  let prisma: PrismaMock;
  let eventsHub: EventsHubMock;

  beforeEach(() => {
    const notifications = [
      {
        id: 'n1',
        utilisateurId,
        type: 'TEST',
        titre: 'T1',
        message: 'M1',
        lue: false,
        luAt: null,
        payload: null,
        createdAt: new Date('2026-11-30T09:00:00Z'),
      },
    ];
    prisma = creerPrismaMock(notifications);
    eventsHub = creerEventsHubMock();
    service = new NotificationsService(
      prisma as unknown as PrismaClient,
      eventsHub as unknown as EventsHubService,
    );
  });

  it('liste les notifications avec pagination', async () => {
    const resultat = await service.listerNotifications(utilisateurId, {
      page: 1,
      pageSize: 20,
    });

    expect(resultat.data).toHaveLength(1);
    expect(resultat.meta).toEqual({ page: 1, pageSize: 20, total: 1 });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { utilisateurId },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 20,
      }),
    );
  });

  it('filtre par lue', async () => {
    await service.listerNotifications(utilisateurId, { page: 1, pageSize: 20, lue: true });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { utilisateurId, lue: true } }),
    );
  });

  it('marque une notification comme lue et retourne true', async () => {
    prisma.notification.findUnique.mockResolvedValue({
      id: 'n1',
      utilisateurId,
    });

    const marquee = await service.marquerLue('n1', utilisateurId, true);

    expect(marquee).toBe(true);
    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { id: 'n1' },
      data: { lue: true, luAt: expect.any(Date) },
    });
  });

  it('retourne false si la notification appartient a un autre utilisateur', async () => {
    prisma.notification.findUnique.mockResolvedValue({
      id: 'n1',
      utilisateurId: 'autre-utilisateur',
    });

    const marquee = await service.marquerLue('n1', utilisateurId, true);

    expect(marquee).toBe(false);
    expect(prisma.notification.update).not.toHaveBeenCalled();
  });

  it('marque toutes les notifications comme lues et retourne le count', async () => {
    const count = await service.marquerToutesLues(utilisateurId);

    expect(count).toBe(1);
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { utilisateurId, lue: false },
      data: { lue: true, luAt: expect.any(Date) },
    });
  });
});