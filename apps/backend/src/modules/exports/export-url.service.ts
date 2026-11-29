// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sign as signerRsa, verify as verifierRsa } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  chargerConfigAuth,
  type AuthConfig,
} from '../../config/auth.config';

/**
 * Service de signature et de verification d'URL pre-signees pour le telechargement
 * d'exports (XLSX, PDF, ICS).
 *
 * Utilise les cles RS256 existantes (JWT_KEYS_DIRECTORY) avec des claims distincts
 * des tokens d'access : typ:'export-download', aud:'takt-export', sub:<exportId>.
 * L'expiration est determinee par exp = dateGeneration + 24 h.
 *
 * Aucun nouveau secret n'est introduce (SPEC_SECRETS §3).
 */
@Injectable()
export class ExportUrlService {
  private readonly logger = new Logger(ExportUrlService.name);
  private readonly config: AuthConfig;
  private clePriveeCache: string | null = null;
  private clePubliqueCache: string | null = null;

  constructor(private readonly configService: ConfigService) {
    const envAuth = {
      JWT_KEYS_DIRECTORY: configService.get<string>('JWT_KEYS_DIRECTORY') ?? '',
      JWT_ACTIVE_KEY_ID: configService.get<string>('JWT_ACTIVE_KEY_ID') ?? 'active',
      JWT_PREVIOUS_KEY_IDS: configService.get<string>('JWT_PREVIOUS_KEY_IDS') ?? '',
      JWT_ISSUER: configService.get<string>('JWT_ISSUER') ?? 'takt',
      JWT_AUDIENCE: configService.get<string>('JWT_AUDIENCE') ?? 'takt-api',
      JWT_ACCESS_TTL: configService.get<string>('JWT_ACCESS_TTL') ?? '15m',
      JWT_REFRESH_TTL: configService.get<string>('JWT_REFRESH_TTL') ?? '7d',
    };
    this.config = chargerConfigAuth(envAuth);
  }

  /** Base URL de l'API (pour construire l'URL de telechargement complete). */
  private get baseUrl(): string {
    return (
      this.configService.get<string>('EXPORT_BASE_URL') ??
      this.configService.get<string>('API_BASE_URL') ??
      'http://localhost:3000'
    );
  }

  /** Charge la cle privee active depuis le repertoire de cles. */
  private lireClePrivee(): string {
    if (!this.clePriveeCache) {
      this.clePriveeCache = readFileSync(
        join(this.config.keysDirectory, `${this.config.activeKeyId}.private.pem`),
        'utf8',
      );
    }
    return this.clePriveeCache;
  }

  /** Charge la cle publique active. */
  private lireClePublique(): string {
    if (!this.clePubliqueCache) {
      this.clePubliqueCache = readFileSync(
        join(this.config.keysDirectory, `${this.config.activeKeyId}.public.pem`),
        'utf8',
      );
    }
    return this.clePubliqueCache;
  }

  /** Construit l'en-tete JWT RS256. */
  private enteteJwt(): string {
    return Buffer.from(
      JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: this.config.activeKeyId }),
    ).toString('base64url');
  }

  /**
   * Signe une charge utile JWT avec la cle privee active (RS256).
   */
  private signer(claims: object): string {
    const entete = this.enteteJwt();
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signature = signerRsa(
      'RSA-SHA256',
      Buffer.from(`${entete}.${payload}`),
      this.lireClePrivee(),
    );
    return `${entete}.${payload}.${signature.toString('base64url')}`;
  }

  /**
   * Verifie la signature et les claims d'un jeton d'export-download.
   * Retourne les claims decodes si valide, sinon lance une erreur.
   */
  verifier(token: string): { sub: string; exp: number } {
    const parties = token.split('.');
    if (parties.length !== 3) {
      throw new Error('Jeton d’export mal forme');
    }

    const [entete, payload, signature] = parties;
    const donneesASigner = Buffer.from(`${entete}.${payload}`);
    const signatureBuffer = Buffer.from(signature!, 'base64url');

    const estValide = verifierRsa(
      'RSA-SHA256',
      donneesASigner,
      this.lireClePublique(),
      signatureBuffer,
    );
    if (!estValide) {
      throw new Error('Signature de jeton invalide');
    }

    // any-justify: decodage base64url d'un payload JWT (chaîne known-good)
    const claims = JSON.parse(
      Buffer.from(payload!, 'base64url').toString('utf8'),
    ) as {
      typ?: string;
      aud?: string;
      sub?: string;
      exp?: number;
      iss?: string;
    };

    if (claims.typ !== 'export-download') {
      throw new Error('Type de jeton non attendu');
    }
    if (claims.aud !== 'takt-export') {
      throw new Error('Audience de jeton invalide');
    }
    if (!claims.sub) {
      throw new Error('Sujet du jeton manquant');
    }
    if (!claims.exp || Date.now() >= claims.exp * 1000) {
      throw new Error('Jeton expire');
    }

    return { sub: claims.sub, exp: claims.exp };
  }

  /**
   * Genere une URL pre-signee valable 24 h a compter de dateGeneration.
   * Retourne l'URL complete et sa date d'expiration.
   */
  genererUrl(exportId: string, dateGeneration: Date): {
    url: string;
    expiresAt: Date;
  } {
    const expiresAt = new Date(dateGeneration.getTime() + 24 * 60 * 60 * 1000);
    const maintenant = Math.floor(Date.now() / 1000);

    const token = this.signer({
      typ: 'export-download',
      aud: 'takt-export',
      sub: exportId,
      iat: maintenant,
      exp: Math.floor(expiresAt.getTime() / 1000),
      iss: this.config.issuer,
    });

    const url = `${this.baseUrl}/api/v1/exports/${exportId}/telechargement?token=${token}`;
    this.logger.log(
      `URL pre-signee generee pour l'export ${exportId} (expire le ${expiresAt.toISOString()})`,
    );
    return { url, expiresAt };
  }

  /**
   * Extrait l'ID d'export depuis un jeton valide (sans verifier l'expiration
   * si verifierExpiration est false). Utilise a des fins de diagnostic.
   */
  extraireExportIdSansVerification(token: string): string | null {
    try {
      const parties = token.split('.');
      if (parties.length !== 3) return null;
      const claims = JSON.parse(
        Buffer.from(parties[1]!, 'base64url').toString('utf8'),
      ) as { sub?: string };
      return claims.sub ?? null;
    } catch {
      return null;
    }
  }
}