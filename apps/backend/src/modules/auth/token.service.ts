// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable } from '@nestjs/common';
import { createHmac, createSign, randomUUID } from 'node:crypto';
import { zAccessTokenClaims, zRefreshTokenClaims } from '@takt/contracts';
import { AuthConfig, lireClePem } from '../../config/auth.config';
import { ErreurJwt, JwtStrategy } from './jwt-strategy';
import { RevokedRefreshTokenStore } from './revoked-refresh-token.store';

/** Identité applicative portée par un access token. */
export interface IdentiteAccessToken {
  sub: string;
  role: 'admin' | 'gest' | 'rdep' | 'dir';
  departementIds: string[];
}

/** Jeton signé et claims correspondants. */
export interface JetonSigne<T> {
  token: string;
  claims: T;
}

/** Service de signature, validation et rotation des jetons RS256. */
@Injectable()
export class TokenService {
  private readonly strategy: JwtStrategy;

  constructor(
    private readonly config: AuthConfig,
    private readonly revokedStore: RevokedRefreshTokenStore,
  ) {
    this.strategy = new JwtStrategy(config);
  }

  /** Durée de vie (secondes) d'un refresh token. */
  get refreshTtlSeconds(): number {
    return this.config.refreshTtlSeconds;
  }

  /** Signe un access token de durée courte. */
  signAccessToken(
    identite: IdentiteAccessToken,
  ): JetonSigne<ReturnType<typeof zAccessTokenClaims.parse>> {
    const maintenant = Math.floor(Date.now() / 1000);
    const claims = zAccessTokenClaims.parse({
      ...identite,
      typ: 'access',
      jti: randomUUID(),
      iat: maintenant,
      nbf: maintenant,
      exp: maintenant + this.config.accessTtlSeconds,
      iss: this.config.issuer,
      aud: this.config.audience,
    });
    return { token: this.signer(claims), claims };
  }

  /** Signe un refresh token belonging to a new rotation family. */
  signRefreshToken(sub: string): JetonSigne<ReturnType<typeof zRefreshTokenClaims.parse>> {
    const maintenant = Math.floor(Date.now() / 1000);
    const claims = zRefreshTokenClaims.parse({
      typ: 'refresh',
      sub,
      jti: randomUUID(),
      familyId: randomUUID(),
      iat: maintenant,
      nbf: maintenant,
      exp: maintenant + this.config.refreshTtlSeconds,
      iss: this.config.issuer,
      aud: this.config.audience,
    });
    return { token: this.signer(claims), claims };
  }

  /** Vérifie un access token. */
  verifyAccessToken(token: string): ReturnType<typeof zAccessTokenClaims.parse> {
    return this.strategy.verifyAccessToken(token);
  }

  /** Vérifie cryptographiquement un refresh token. */
  verifyRefreshToken(token: string): ReturnType<typeof zRefreshTokenClaims.parse> {
    return this.strategy.verifyRefreshToken(token);
  }

  /**
   * Consomme atomiquement un refresh token et en émet un nouveau de même famille.
   *
   * La transaction de persistance est déclenchée par le store : le successeur
   * n'est créé que si l'ancien jti a été consommé par cette transaction.
   */
  async rotateRefreshToken(
    token: string,
  ): Promise<JetonSigne<ReturnType<typeof zRefreshTokenClaims.parse>>> {
    const claims = this.strategy.verifyRefreshToken(token);
    const maintenant = Math.floor(Date.now() / 1000);
    const nouveau = zRefreshTokenClaims.parse({
      ...claims,
      jti: randomUUID(),
      iat: maintenant,
      nbf: maintenant,
      exp: maintenant + this.config.refreshTtlSeconds,
    });
    const rotationReussie = await this.revokedStore.rotationner(
      claims.jti,
      nouveau.jti,
      claims.familyId,
      claims.sub,
      new Date(nouveau.exp * 1000),
    );
    if (!rotationReussie) {
      throw new ErreurJwt('Refresh token déjà utilisé');
    }
    return { token: this.signer(nouveau), claims: nouveau };
  }

  /** Hache une valeur de rate limiting avec la clé privée active (HMAC-SHA256). */
  hacherPourRateLimit(valeur: string): string {
    return createHmac('sha256', lireClePem(this.config, this.config.activeKeyId, 'private'))
      .update(valeur)
      .digest('hex');
  }

  /** Signe une charge utile JWT avec la clé privée active. */
  private signer(claims: object): string {
    const entete = { alg: 'RS256', typ: 'JWT', kid: this.config.activeKeyId };
    const enteteBase64 = Buffer.from(JSON.stringify(entete)).toString('base64url');
    const chargeBase64 = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signataire = createSign('RSA-SHA256');
    signataire.update(`${enteteBase64}.${chargeBase64}`);
    const signature = signataire
      .sign(lireClePem(this.config, this.config.activeKeyId, 'private'))
      .toString('base64url');
    return `${enteteBase64}.${chargeBase64}.${signature}`;
  }
}
