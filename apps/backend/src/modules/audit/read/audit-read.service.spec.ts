// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PrismaClient } from '@takt/db';
import { AuditReadService } from './audit-read.service';

type PrismaMock = {
  journalAudit: { deleteMany: ReturnType<typeof vi.fn> };
  securityEvent: { deleteMany: ReturnType<typeof vi.fn> };
  $transaction: ReturnType<typeof vi.fn>;
};

function creerPrismaMock(): PrismaMock {
  const deleteJournal = vi.fn().mockResolvedValue({ count: 3 });
  const deleteSecurity = vi.fn().mockResolvedValue({ count: 7 });
  return {
    journalAudit: { deleteMany: deleteJournal },
    securityEvent: { deleteMany: deleteSecurity },
    $transaction: vi.fn().mockResolvedValue([{ count: 3 }, { count: 7 }]),
  };
}

describe('AuditReadService.purgeDonneesAnciennes (TAKT-L10-06)', () => {
  let prisma: PrismaMock;
  let service: AuditReadService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = creerPrismaMock();
    service = new AuditReadService(prisma as unknown as PrismaClient);
    // seuil de rétention : 5 ans = 1825 jours (champ privé, accède via cast)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((service as any).RETENTION_DAYS).toBe(5 * 365);
  });

  it('supprime les entees de plus de 5 ans sur les deux tables', async () => {
    const resultat = await service.purgeDonneesAnciennes();

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.journalAudit.deleteMany).toHaveBeenCalledTimes(1);
    expect(prisma.securityEvent.deleteMany).toHaveBeenCalledTimes(1);

    // verifie la date limite dans les appels deleteMany
    const argsJournal = prisma.journalAudit.deleteMany.mock.calls[0]![0];
    const argsSecurity = prisma.securityEvent.deleteMany.mock.calls[0]![0];
    expect(argsJournal).toEqual({ where: { horodatage: { lt: expect.any(Date) } } });
    expect(argsSecurity).toEqual({ where: { createdAt: { lt: expect.any(Date) } } });

    expect(resultat).toEqual({ journalAudit: 3, securityEvent: 7 });
  });

  it('est idempotente quand aucune entree ne depasse le seuil', async () => {
    prisma.$transaction.mockResolvedValue([{ count: 0 }, { count: 0 }]);

    const resultat = await service.purgeDonneesAnciennes();

    expect(resultat).toEqual({ journalAudit: 0, securityEvent: 0 });
  });
});
