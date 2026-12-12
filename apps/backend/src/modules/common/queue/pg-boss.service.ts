// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Job pg-boss minimal exposé aux consommateurs de files. */
export interface JobPgBoss {
  readonly id: string;
  readonly data: unknown;
}

/**
 * Gestionnaire de lot de jobs pg-boss v12.
 *
 * En pg-boss v12, `work()` délivre un **lot** de jobs au gestionnaire ;
 * chaque job est soldé par pg-boss à la fin du traitement.
 */
export type GestionnaireJobs = (jobs: JobPgBoss[]) => Promise<void>;

/**
 * Surface minimale de l'API pg-boss utilisée par l'adaptateur.
 *
 * pg-boss étant un module ESM sans typage statique utilisable en CommonJS,
 * cette interface décrit les seuls points d'entrée appelés ici.
 */
interface ClientPgBoss {
  start(): Promise<unknown>;
  stop(): Promise<void>;
  createQueue(nom: string): Promise<void>;
  work(nom: string, gestionnaire: GestionnaireJobs): Promise<string>;
  send(
    nom: string,
    donnees: Record<string, unknown>,
    options: Record<string, unknown>,
  ): Promise<string | null>;
}

/**
 * Adaptateur générique de la file de jobs pg-boss.
 *
 * pg-boss est un package ESM ; son instanciation se fait par import dynamique
 * afin de rester compatible avec le backend CommonJS (GG-02, stack autorisée).
 *
 * Ce service est le **propriétaire unique** de la connexion pg-boss de
 * l’application : il crée les files à la demande et enregistre les
 * consommateurs. Les modules `exports`, `notifications` et `generation` s’y
 * branchent, ce qui évite qu’un même module ouvre une seconde connexion.
 *
 * Aucune logique métier : il expose uniquement l’envoi de jobs, la création
 * de files et l’enregistrement de consommateurs.
 *
 * En environnement de test ou si pg-boss est indisponible, le service se
 * dégrade en mode silencieux (les jobs sont ignorés avec un avertissement)
 * pour ne pas bloquer l’initialisation de l’application.
 */
@Injectable()
export class PgBossService implements OnModuleDestroy {
  private readonly logger = new Logger(PgBossService.name);
  private boss: ClientPgBoss | null = null;
  private readonly fichiersCrees = new Set<string>();
  private connexion: Promise<ClientPgBoss | null> | null = null;

  constructor(private readonly config: ConfigService) {}

  /**
   * Connexion paresseuse : l’instance pg-boss est créée et démarrée au
   * premier usage effectif (envoi de job ou enregistrement d’un consommateur).
   * Le mode test ne se connecte jamais.
   */
  private async obtenirBoss(): Promise<ClientPgBoss | null> {
    if (this.boss) {
      return this.boss;
    }
    if (process.env.NODE_ENV === 'test') {
      return null;
    }
    if (!this.connexion) {
      this.connexion = this.connecter();
    }
    return this.connexion;
  }

  /** Crée l’instance pg-boss et démarre la connexion. */
  private async connecter(): Promise<ClientPgBoss | null> {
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

      this.boss = new PgBoss(databaseUrl) as unknown as ClientPgBoss;
      await this.boss.start();
      this.logger.log('Connexion pg-boss initialisée');
      return this.boss;
    } catch (err) {
      this.logger.warn(
        `pg-boss non disponible (${err instanceof Error ? err.message : String(err)}), les jobs ne pourront pas être envoyés`,
      );
      return null;
    }
  }

  /** Initialise la connexion pg-boss et crée les files déclarées. */
  async initialiser(nomsFiles: readonly string[]): Promise<void> {
    for (const nom of nomsFiles) {
      await this.creerFile(nom);
    }
  }

  /**
   * Crée une file pg-boss si elle n’existe pas encore.
   * L’opération est idempotente (`create_queue` fait un `ON CONFLICT DO NOTHING`).
   */
  async creerFile(nom: string): Promise<void> {
    if (this.fichiersCrees.has(nom)) {
      return;
    }
    const boss = await this.obtenirBoss();
    if (!boss) {
      return;
    }
    try {
      await boss.createQueue(nom);
      this.fichiersCrees.add(nom);
      this.logger.log(`File pg-boss créée : ${nom}`);
    } catch (err) {
      this.logger.warn(
        `Impossible de créer la file ${nom} : ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /**
   * Enregistre un consommateur sur une file pg-boss.
   *
   * pg-boss v12 délivre un lot de jobs au gestionnaire ; le lot est soldé
   * quand le gestionnaire se résout sans erreur.
   */
  async enregistrerWorker(
    nomFile: string,
    gestionnaire: GestionnaireJobs,
  ): Promise<void> {
    const boss = await this.obtenirBoss();
    if (!boss) {
      this.logger.warn(
        `pg-boss non initialisé : consommateur ${nomFile} non démarré`,
      );
      return;
    }
    await this.creerFile(nomFile);
    try {
      await boss.work(nomFile, gestionnaire);
      this.logger.log(`Consommateur pg-boss démarré : ${nomFile}`);
    } catch (err) {
      this.logger.warn(
        `Impossible de démarrer le consommateur ${nomFile} : ${err instanceof Error ? err.message : String(err)}`,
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

  /** Ferme la connexion pg-boss à l’arrêt de l’application. */
  async onModuleDestroy(): Promise<void> {
    await this.arreter();
  }

  /** Envoie un job dans une file pg-boss. */
  async envoyer(
    nomFile: string,
    donnees: Record<string, unknown>,
    options?: Record<string, unknown>,
  ): Promise<string> {
    const boss = await this.obtenirBoss();
    if (!boss) {
      this.logger.warn(`pg-boss non initialisé : job non envoyé (${nomFile})`);
      return '';
    }
    await this.creerFile(nomFile);
    try {
      const id = await boss.send(nomFile, donnees, {
        retryLimit: 2,
        retryBackoff: true,
        expireInSeconds: 3600,
        ...options,
      });
      this.logger.log(`Job envoyé dans '${nomFile}' : ${id}`);
      return typeof id === 'string' ? id : '';
    } catch (err) {
      this.logger.warn(
        `Envoi du job '${nomFile}' impossible : ${err instanceof Error ? err.message : String(err)}`,
      );
      return '';
    }
  }

  get estPret(): boolean {
    return this.boss !== null;
  }
}
