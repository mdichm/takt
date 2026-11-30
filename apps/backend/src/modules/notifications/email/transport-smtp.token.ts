// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Données d'un email à envoyer.
 */
export interface EmailMessage {
  destinataire: string;
  sujet: string;
  corpsTexte: string;
  corpsHtml?: string;
}

/**
 * Résultat d'envoi d'email.
 */
export type EmailSendResult = { accepte: boolean; messageId?: string; erreur?: string };

/**
 * Jeton d'injection du transport SMTP.
 *
 * L'implémentation par défaut (`TransportSmtpJournalise`) journalise le contenu
 * de l'email sans l'envoyer réellement, afin d'éviter toute dépendance externe
 * (pas de `nodemailer`, GG-02). Une implémentation SMTP institutionnelle peut
 * être branchée via ce token sans modifier le module `notifications`.
 *
 * Dépend uniquement de `common`.
 */
export const SMTP_TRANSPORT = Symbol('SMTP_TRANSPORT');

/**
 * Contrat du transport d'emails.
 */
export interface SmtpTransport {
  envoyer(message: EmailMessage): Promise<EmailSendResult>;
}

/**
 * Fournit une implémentation du transport SMTP basée sur la configuration.
 * En l'absence de credentials SMTP réels, le transport se contente de
 * journaliser le message (mode développement / tests).
 */
@Injectable()
export class SmtpTransportFactory {
  private readonly logger = new Logger(SmtpTransportFactory.name);

  constructor(private readonly config: ConfigService) {}

  creer(): SmtpTransport {
    const user = this.config.get<string>('SMTP_USER') ?? '';
    const password = this.config.get<string>('SMTP_PASSWORD') ?? '';

    // Aucun credential SMTP configuré : mode journalisation uniquement.
    if (!user || !password) {
      this.logger.warn(
        'Aucun credential SMTP configure : transport en mode journalisation (aucun email n\'est envoyé).',
      );
      return new TransportSmtpJournalise(this.logger);
    }

    // Credentials presentes : transport SMTP reel (infra institutionnelle,
    // hors perimetre TAKT-L10-05, GG-13).
    const host = this.config.get<string>('SMTP_HOST') ?? 'localhost';
    const port = this.config.get<number>('SMTP_PORT') ?? 25;
    return new TransportSmtpReel(host, port, user, password, this.logger);
  }
}

/**
 * Transport par défaut : journalise le contenu de l'email sans l'envoyer.
 */
class TransportSmtpJournalise implements SmtpTransport {
  private readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  async envoyer(message: EmailMessage): Promise<EmailSendResult> {
    this.logger.log(
      `[EMAIL JOURNALISE] a=${message.destinataire} sujet="${message.sujet}"\n` +
        `--- corps texte ---\n${message.corpsTexte}\n` +
        (message.corpsHtml ? `--- corps HTML ---\n${message.corpsHtml}\n` : '') +
        '--- fin ---',
    );
    return { accepte: true, messageId: `journalise-${Date.now()}` };
  }
}

/**
 * Transport SMTP reel (stub) : lance une erreur explicite indiquant que
 * l'infra SMTP n'est pas encore branchee.
 */
class TransportSmtpReel implements SmtpTransport {
  private readonly logger: Logger;

  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly user: string,
    private readonly password: string,
    logger: Logger,
  ) {
    this.logger = logger;
  }

  async envoyer(message: EmailMessage): Promise<EmailSendResult> {
    this.logger.error(
      `Transport SMTP reel non implante (${this.host}:${this.port}). ` +
        `Email non envoye a ${message.destinataire} (sujet: ${message.sujet}).`,
    );
    return {
      accepte: false,
      erreur: `Transport SMTP reel non implemente (${this.host}:${this.port})`,
    };
  }
}