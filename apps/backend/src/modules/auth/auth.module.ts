// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthConfig, chargerConfigAuth } from '../../config/auth.config';
import { CommonModule } from '../common/common.module';
import { AuditModule } from '../audit/audit.module';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PasswordService } from './password.service';
import { SessionRefreshStore } from './session-refresh.store';
import { RateLimitStore } from './rate-limit.store';
import { TokenService } from './token.service';
import { JwtVerificateurImpl, verificateurJwtProvider } from './jwt-verificateur.impl';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { Reflector } from '@nestjs/core';

/** Module regroupant les services de sécurité de l'authentification. */
@Module({
  imports: [ConfigModule, CommonModule, AuditModule],
  controllers: [AuthController],
  providers: [
    PasswordService,
    SessionRefreshStore,
    RateLimitStore,
    AuthService,
    {
      provide: TokenService,
      // Le store injecté est bien `SessionRefreshStore` (implémentation
      // PostgreSQL transactionnelle de `RevokedRefreshTokenStore`) : aucun
      // fallback mémoire en production (refus sûr si PostgreSQL est indisponible).
      inject: [ConfigService, SessionRefreshStore],
      useFactory: (config: ConfigService, revokedStore: SessionRefreshStore): TokenService => {
        const authConfig: AuthConfig = chargerConfigAuth({
          JWT_KEYS_DIRECTORY: config.get<string>('JWT_KEYS_DIRECTORY', '/run/secrets/jwt'),
          JWT_ACTIVE_KEY_ID: config.get<string>('JWT_ACTIVE_KEY_ID', 'active'),
          JWT_PREVIOUS_KEY_IDS: config.get<string>('JWT_PREVIOUS_KEY_IDS', ''),
          JWT_ISSUER: config.get<string>('JWT_ISSUER', 'takt'),
          JWT_AUDIENCE: config.get<string>('JWT_AUDIENCE', 'takt-api'),
          JWT_ACCESS_TTL: config.get<string>('JWT_ACCESS_TTL', '15m'),
          JWT_REFRESH_TTL: config.get<string>('JWT_REFRESH_TTL', '7d'),
        });
        return new TokenService(authConfig, revokedStore);
      },
    },
    JwtVerificateurImpl,
    verificateurJwtProvider,
    JwtAuthGuard,
    Reflector,
  ],
  exports: [
    PasswordService,
    TokenService,
    SessionRefreshStore,
    verificateurJwtProvider,
    JwtAuthGuard,
    Reflector,
  ],
})
export class AuthModule {}
