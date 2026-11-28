// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Adaptateur générique de la file de jobs pg-boss.
 *
 * pg-boss est un package ESM ; son instanciation se fait par import dynamique
 * afin de rester compatible avec le backend CommonJS (GG-02, stack autorisée).
 *
 * Ce service est utilisé par `exports` et `notifications` pour enfiler les
 * jobs asynchrones liés à la publication (exports xlsx/pdf/ics, email).
 *
 * Aucune logique métier : il expose uniquement l’envoi de jobs.
 *
 * En environnement de test ou si pg-boss est indisponible, le service se
 * dégrade en mode silencieux (les jobs sont ignorés avec un avertissement)
 * pour ne pas bloquer l’initialisation de l’application.
 */
@Injectable()
export class PgBossService {
  private readonly logger = new Logger(PgBossService.name);
  // any-justify: pg-boss est un module ESM chargé par import dynamique ;
  // le backend est CommonJS, pas de typage statique possible.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private boss: any = null;

  constructor(private readonly config: ConfigService) {}

  /** Initialise la connexion pg-boss et crée les files déclarées. */
  async initialiser(nomsFiles: readonly string[]): Promise<void> {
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

      for (const nom of nomsFiles) {
        await this.boss.createQueue(nom);
      }

      this.logger.log(
        `Files pg-boss initialisées : ${nomsFiles.join(', ')}`,
      );
    } catch (err) {
      this.logger.warn(
        `pg-boss non disponible (${err instanceof Error ? err.message : String(err)}), les jobs ne pourront pas être envoyés`,
      );
    }
  }

  /** Ferme la connexion pg-boss. */
  async arreter(): Promise<void> {
    if (this.boss) {
      await this.boss.stop();
      this.boss = null;
      this.logger.log('Connexion pg-boss fermée');
    }
  }

  /** Envoie un job dans une file pg-boss. */
  async envoyer(
    nomFile: string,
    donnees: Record<string, unknown>,
    options?: Record<string, unknown>,
  ): Promise<string> {
    if (!this.boss) {
      this.logger.warn(`pg-boss non initialisé : job non envoyé (${nomFile})`);
      return '';
    }
    // any-justify: pg-boss est ESM typé dynamiquement, le backend est CJS
    const id = await this.boss.send(nomFile, donnees, {
      retryLimit: 2,
      retryBackoff: true,
      expireInSeconds: 3600,
      ...options,
    });
    this.logger.log(`Job envoyé dans '${nomFile}' : ${id}`);
    return id as string;
  }

  get estPret(): boolean {
    return this.boss !== null;
  }
}
