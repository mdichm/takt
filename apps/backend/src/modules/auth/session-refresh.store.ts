// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable } from '@nestjs/common';
import { PRISMA } from '../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { RevokedRefreshTokenStore } from './revoked-refresh-token.store';

/**
 * Stockage persistant des familles de jetons de rafraîchissement (table
 * `SessionRefresh`).
 *
 * Sémantique de rotation : un jti est « consommé » lorsqu'il est présenté pour
 * rafraîchir ; son enregistrement est alors supprimé et un nouvel enregistrement
 * (nouveau jti, même famille) est créé par l'appelant. Tout rejeu d'un jti
 * absent ou déjà consommé est donc rejeté et la famille est révoquée.
 *
 * L'accès à Prisma passe par le jeton d'injection `PRISMA` (fournie par
 * `CommonModule`), sans import relatif du sous-module Prisma (règle
 * d'architecture des modules).
 */
@Injectable()
export class SessionRefreshStore implements RevokedRefreshTokenStore {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient) {}

  /**
   * Consomme atomiquement l'ancien jeton et crée son successeur.
   *
   * La suppression conditionnelle PostgreSQL constitue le point de contention :
   * une seule transaction concurrente peut supprimer le jti. Les autres
   * transactions observent zéro ligne supprimée, considèrent cela comme un rejeu
   * et révoquent
   * la famille entière.
   */
  async rotationner(
    ancienJti: string,
    nouveauJti: string,
    familyId: string,
    utilisateurId: string,
    expiresAt: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const consomme = await tx.sessionRefresh.deleteMany({
        where: { jti: ancienJti, familyId, estRevoque: false },
      });

      if (consomme.count !== 1) {
        await tx.sessionRefresh.updateMany({
          where: { familyId },
          data: { estRevoque: true },
        });
        return false;
      }

      await tx.sessionRefresh.create({
        data: { jti: nouveauJti, familyId, utilisateurId, expiresAt },
      });
      return true;
    });
  }

  /** Révoque toutes les sessions persistées d'un utilisateur. */
  async revokeAllForUser(utilisateurId: string): Promise<void> {
    await this.prisma.sessionRefresh.updateMany({
      where: { utilisateurId, estRevoque: false },
      data: { estRevoque: true },
    });
  }

  /** Révoque toute une famille de jetons (ex: logout, rejet de rejeu). */
  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.sessionRefresh.updateMany({
      where: { familyId },
      data: { estRevoque: true },
    });
  }

  /** Indique si un jti est révoqué, inconnu ou appartient à une autre famille. */
  async isRevoked(jti: string, familyId: string): Promise<boolean> {
    const session = await this.prisma.sessionRefresh.findUnique({
      where: { jti },
    });
    if (!session) {
      return true;
    }
    return session.estRevoque || session.familyId !== familyId;
  }

  /** Crée l'enregistrement d'un nouveau jti (appelé après login ou rotation). */
  async creerSession(
    jti: string,
    familyId: string,
    utilisateurId: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.prisma.sessionRefresh.create({
      data: { jti, familyId, utilisateurId, expiresAt },
    });
  }

  /** Purge les sessions expirées (maintenance, non critique pour la sécurité). */
  async purgerSessionsExpirees(): Promise<void> {
    await this.prisma.sessionRefresh.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  }
}
