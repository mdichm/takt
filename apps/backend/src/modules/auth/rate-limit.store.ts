// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@takt/db';
import { PRISMA } from '../common/di/prisma.token';
import { TokenService } from './token.service';

/** Dimension de limitation d'authentification. */
export type CategorieRateLimit = 'IP' | 'UTILISATEUR';

/** Résultat de la réservation atomique d'une tentative de connexion. */
export interface ReservationRateLimit {
  limiteAtteinte: boolean;
}

/** Durée de la fenêtre fixe de limitation, en millisecondes. */
const FENETRE_MS = 15 * 60 * 1000;

/** Nombre maximal d'échecs par IP sur une fenêtre. */
export const MAX_ECHECS_IP = 10;

/** Nombre maximal d'échecs par utilisateur sur une fenêtre. */
export const MAX_ECHECS_UTILISATEUR = 5;

/**
 * Compteurs de limitation persistés dans PostgreSQL.
 *
 * Une tentative réserve atomiquement une place dans les deux dimensions. Une
 * connexion réussie annule uniquement la réservation courante de l'IP ; les
 * échecs antérieurs de cette IP restent comptés. Le compteur utilisateur est
 * remis à zéro après une authentification réussie.
 */
@Injectable()
export class RateLimitStore implements OnModuleInit, OnModuleDestroy {
  private timerPurge: NodeJS.Timeout | undefined;

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly tokenService: TokenService,
  ) {}

  /** Programme la purge des fenêtres expirées toutes les cinq minutes. */
  onModuleInit(): void {
    this.timerPurge = setInterval(() => {
      void this.purgerExpires();
    }, 5 * 60 * 1000);
    this.timerPurge.unref();
  }

  /** Arrête la purge périodique lors de l'arrêt de l'application. */
  onModuleDestroy(): void {
    if (this.timerPurge) {
      clearInterval(this.timerPurge);
    }
  }

  /**
   * Réserve une tentative pour l'IP et l'identifiant utilisateur.
   *
   * Les clés sont des HMAC de la catégorie, de la valeur et du début de la
   * fenêtre. Elles ne permettent pas de retrouver une adresse IP ou un e-mail.
   */
  async reserver(ip: string, email: string): Promise<ReservationRateLimit> {
    const fenetreDebut = this.debutFenetre(new Date());
    const expireLe = new Date(fenetreDebut.getTime() + FENETRE_MS);
    const cleIp = this.cle('IP', ip, fenetreDebut);
    const cleUtilisateur = this.cle('UTILISATEUR', email.trim().toLowerCase(), fenetreDebut);

    const [compteurIp, compteurUtilisateur] = await this.prisma.$transaction([
      this.prisma.authRateLimitBucket.upsert({
        where: { cle: cleIp },
        create: { cle: cleIp, categorie: 'IP', compteur: 1, fenetreDebut, expireLe },
        update: { compteur: { increment: 1 }, updatedAt: new Date() },
      }),
      this.prisma.authRateLimitBucket.upsert({
        where: { cle: cleUtilisateur },
        create: {
          cle: cleUtilisateur,
          categorie: 'UTILISATEUR',
          compteur: 1,
          fenetreDebut,
          expireLe,
        },
        update: { compteur: { increment: 1 }, updatedAt: new Date() },
      }),
    ]);

    const limiteAtteinte =
      compteurIp.compteur > MAX_ECHECS_IP || compteurUtilisateur.compteur > MAX_ECHECS_UTILISATEUR;
    if (limiteAtteinte) {
      await this.annulerReservation(cleIp, cleUtilisateur);
    }

    return { limiteAtteinte };
  }

  /**
   * Confirme une authentification réussie.
   *
   * Le compteur utilisateur est remis à zéro. Pour l'IP, seule la réservation
   * courante est annulée : les échecs antérieurs de la même IP restent comptés.
   */
  async confirmerReussite(ip: string, email: string): Promise<void> {
    const fenetreDebut = this.debutFenetre(new Date());
    const cleIp = this.cle('IP', ip, fenetreDebut);
    const cleUtilisateur = this.cle('UTILISATEUR', email.trim().toLowerCase(), fenetreDebut);

    await this.prisma.$transaction([
      this.prisma.authRateLimitBucket.updateMany({
        where: { cle: cleIp, compteur: { gt: 0 } },
        data: { compteur: { decrement: 1 }, updatedAt: new Date() },
      }),
      this.prisma.authRateLimitBucket.deleteMany({ where: { cle: cleUtilisateur } }),
    ]);
  }

  /** Annule la réservation courante lorsqu'une limite a déjà été atteinte. */
  private async annulerReservation(cleIp: string, cleUtilisateur: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.authRateLimitBucket.updateMany({
        where: { cle: cleIp, compteur: { gt: 0 } },
        data: { compteur: { decrement: 1 }, updatedAt: new Date() },
      }),
      this.prisma.authRateLimitBucket.updateMany({
        where: { cle: cleUtilisateur, compteur: { gt: 0 } },
        data: { compteur: { decrement: 1 }, updatedAt: new Date() },
      }),
    ]);
  }

  /** Supprime les compteurs expirés (maintenance non critique). */
  async purgerExpires(): Promise<void> {
    await this.prisma.authRateLimitBucket.deleteMany({
      where: { expireLe: { lt: new Date() } },
    });
  }

  /** Calcule le début de la fenêtre fixe à partir d'une date. */
  private debutFenetre(date: Date): Date {
    return new Date(Math.floor(date.getTime() / FENETRE_MS) * FENETRE_MS);
  }

  /** Produit une clé HMAC stable et non réversible pour une dimension. */
  private cle(categorie: CategorieRateLimit, valeur: string, fenetreDebut: Date): string {
    return this.tokenService.hacherPourRateLimit(
      `${categorie}:${valeur}:${fenetreDebut.toISOString()}`,
    );
  }
}
