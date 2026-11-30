// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PRISMA } from '../common/di/prisma.token';
import { Prisma, PrismaClient } from '@takt/db';
import { type ISecurityEventEmitter } from '../common/di/security-event.token';
import { TypeEvenementSecurite } from '@takt/contracts';

const QUEUE_SECURITY_EVENT = 'security.event';

/**
 * Émetteur d’événements de sécurité (ticket TAKT-L10-06).
 *
 * Écriture asynchrone sur la file pg-boss `security.event` afin de ne pas
 * ralentir les requêtes métier. pg-boss est un module ESM chargé par import
 * dynamique pour rester compatible avec le backend CommonJS (GG-02).
 *
 * « Fail-safe » : un journal de sécurité ne doit jamais perdre d’événement.
 * Si pg-boss est indisponible (ou en environnement de test), l’événement est
 * écrit directement dans la table `SecurityEvent` avec un avertissement.
 *
 * Le consommateur de la file est démarré ici-même (`work()` avec un tableau
 * de jobs, API pg-boss v12). Aucune donnée sensible (mot de passe, hash,
 * jeton) ne doit figurer dans `details`.
 */
@Injectable()
export class SecurityEventService implements ISecurityEventEmitter, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SecurityEventService.name);
  // any-justify: pg-boss est un module ESM chargé par import dynamique ;
  // le backend est CommonJS, pas de typage statique possible.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private boss: any = null;

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly config: ConfigService,
  ) {}

  /** Émet un événement de sécurité (file pg-boss, avec écriture directe en fallback). */
  async enregistrer(
    type: TypeEvenementSecurite,
    donnees: {
      utilisateurId?: string;
      ip?: string;
      userAgent?: string;
      details?: Record<string, unknown>;
    },
  ): Promise<string> {
    const payload: Prisma.SecurityEventUncheckedCreateInput = {
      type,
      utilisateurId: donnees.utilisateurId ?? null,
      ip: donnees.ip ?? null,
      userAgent: donnees.userAgent ?? null,
      details: (donnees.details ?? {}) as Prisma.InputJsonValue,
    };

    if (this.boss) {
      try {
        // any-justify: pg-boss est ESM typé dynamiquement, le backend est CJS
        const id = await this.boss.send(QUEUE_SECURITY_EVENT, payload, {
          retryLimit: 2,
          retryBackoff: true,
          expireInSeconds: 3600,
        });
        this.logger.log(`Événement de sécurité '${String(type)}' enfile (job ${id})`);
        return id as string;
      } catch (err) {
        this.logger.warn(
          `pg-boss indisponible pour l’événement '${String(type)}' : ${
            err instanceof Error ? err.message : String(err)
          } — écriture directe en fallback`,
        );
      }
    } else {
      this.logger.warn(
        `pg-boss non initialisé : événement '${String(type)}' écrit directement en fallback`,
      );
    }

    // Écriture directe (fail-safe ou test).
    const entree = await this.prisma.securityEvent.create({ data: payload });
    return entree.id;
  }

  /** Initialise la connexion pg-boss, crée la file et démarre le consommateur. */
  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test') {
      return;
    }

    try {
      const pgBossModule = await import('pg-boss');
      const PgBoss = pgBossModule.PgBoss;

      const databaseUrl =
        this.config.get<string>('PGBOSS_DATABASE_URL') ??
        this.config.get<string>('DATABASE_URL');

      if (!databaseUrl) {
        throw new Error(
          'PGBOSS_DATABASE_URL (ou DATABASE_URL) est requise pour pg-boss',
        );
      }

      this.boss = new PgBoss(databaseUrl);
      await this.boss.start();
      await this.boss.createQueue(QUEUE_SECURITY_EVENT);

      // any-justify: pg-boss v12 work() reçoit un tableau de jobs ; pas de job.done()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await this.boss.work(QUEUE_SECURITY_EVENT, async (jobs: any[]) => {
        for (const job of jobs) {
          try {
            const { type, utilisateurId, ip, userAgent, details } =
              job.data as {
                type: string;
                utilisateurId?: string;
                ip?: string;
                userAgent?: string;
                details?: Record<string, unknown>;
              };

            await this.prisma.securityEvent.create({
              data: {
                type,
                utilisateurId: utilisateurId ?? null,
                ip: ip ?? null,
                userAgent: userAgent ?? null,
                details: (details ?? {}) as Prisma.InputJsonValue,
              },
            });
          } catch (err) {
            this.logger.error(
              `Échec de l’écriture de l’événement de sécurité (job ${job.id}) : ${
                err instanceof Error ? err.message : String(err)
              }`,
            );
          }
        }
      });

      this.logger.log(`File pg-boss '${QUEUE_SECURITY_EVENT}' initialisée et consommateur démarré`);
    } catch (err) {
      this.logger.warn(
        `pg-boss non disponible (${
          err instanceof Error ? err.message : String(err)
        }), les événements de sécurité seront écrits en direct`,
      );
    }
  }

  /** Ferme la connexion pg-boss. */
  async onModuleDestroy(): Promise<void> {
    if (this.boss) {
      await this.boss.stop();
      this.boss = null;
      this.logger.log('Connexion pg-boss fermée');
    }
  }
}
