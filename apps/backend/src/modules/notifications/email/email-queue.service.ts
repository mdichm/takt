// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { type SmtpTransport, SMTP_TRANSPORT } from './transport-smtp.token';
import { QUEUE_EMAIL_SEND } from '../queues';

/** Données d'un job d'envoi d'email transmis à pg-boss. */
export interface EmailJobData {
  versionId?: string;
  utilisateurId?: string;
  semestreId?: string;
  anneeId?: string;
  datePublication?: string;
  type: string;
  destinataires: string[];
  motif?: string;
  format?: string;
}

/** Nombre maximal de tentatives d'exécution d'un job email (retry borné). */
export const EMAIL_JOB_RETRY_LIMIT = 2;

/**
 * Adaptateur de la file de jobs pg-boss pour l'envoi d'emails institutionnels.
 *
 * pg-boss est un package ESM ; son instanciation se fait par import dynamique
 * afin de rester compatible avec le backend CommonJS (GG-02).
 *
 * Ce service ne contient aucune logique métier : il expose uniquement
 * l'envoi de jobs et l'abonnement au traitement de la file `email.send`.
 *
 * Le consommateur resout les adresses email des destinataires, rend le
 * template FR et delegue l'envoi au transport SMTP (token `SMTP_TRANSPORT`).
 */
@Injectable()
export class EmailQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailQueueService.name);
  // any-justify: pg-boss est un module ESM charge par import dynamique ;
  // le backend est CommonJS, pas de typage statique possible.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private boss: any = null;

  constructor(
    private readonly config: ConfigService,
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(SMTP_TRANSPORT) private readonly smtpTransport: SmtpTransport,
  ) {}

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
      await this.boss.createQueue(QUEUE_EMAIL_SEND);

      // any-justify: pg-boss est ESM, les types du job ne sont pas statiquement disponibles
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await this.boss.work(QUEUE_EMAIL_SEND, async (job: any) => {
        const donnees = job.data as EmailJobData;
        try {
          await this.traiterJobEmail(donnees);
          job.done();
        } catch (err) {
          this.logger.error(
            `Echec du traitement du job email.send ${job.id}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
          throw err;
        }
      });

      this.logger.log(
        `File pg-boss '${QUEUE_EMAIL_SEND}' initialisee et consommateur demarre`,
      );
    } catch (err) {
      this.logger.warn(
        `pg-boss non disponible (${
          err instanceof Error ? err.message : String(err)
        }), les jobs email ne pourront pas etre envoyes`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.boss) {
      await this.boss.stop();
      this.boss = null;
      this.logger.log('Connexion pg-boss fermee');
    }
  }

  /** Envoie un job d'email dans la file pg-boss. */
  async envoyerEmailJob(donnees: EmailJobData): Promise<string> {
    if (!this.boss) {
      throw new Error('pg-boss n’est pas initialise');
    }
    const id = await this.boss.send(QUEUE_EMAIL_SEND, donnees, {
      retryLimit: EMAIL_JOB_RETRY_LIMIT,
      retryBackoff: true,
      expireInSeconds: 3600,
    });
    this.logger.log(`Job email.send envoye : ${id}`);
    return id as string;
  }

  get estPret(): boolean {
    return this.boss !== null;
  }

  /* ------------------------------------------------------------------ */
  /* Traitement d'un job email (consommateur pg-boss)                   */
  /* ------------------------------------------------------------------ */

  private async traiterJobEmail(donnees: EmailJobData): Promise<void> {
    const { rendreEmail } = await import('./email-templates.js');

    // Resout les adresses email des destinataires actifs
    const utilisateurs = await this.prisma.utilisateur.findMany({
      where: {
        id: { in: donnees.destinataires },
        estActif: true,
        notificationsEmail: true,
      },
      select: { id: true, email: true, notificationsEmail: true },
    });

    if (utilisateurs.length === 0) {
      this.logger.log(
        `Job email.send (type ${donnees.type}) : aucun destinataire actif avec notifications email`,
      );
      return;
    }

    for (const utilisateur of utilisateurs) {
      const email = rendreEmail(
        donnees.type,
        utilisateur.email,
        {
          versionId: donnees.versionId,
          semestreId: donnees.semestreId,
          anneeId: donnees.anneeId,
          datePublication: donnees.datePublication,
          motif: donnees.motif,
          format: donnees.format,
        },
      );

      const resultat = await this.smtpTransport.envoyer(email);
      if (!resultat.accepte) {
        this.logger.error(
          `Echec envoi email a ${utilisateur.email} (${donnees.type}): ${
            resultat.erreur
          }`,
        );
      }
    }

    this.logger.log(
      `Job email.send (type ${donnees.type}) : ${utilisateurs.length} email(s) traite(s)`,
    );
  }
}