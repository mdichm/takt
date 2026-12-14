// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Injectable } from '@nestjs/common';

/** Persistance des jetons de rafraîchissement consommés ou révoqués. */
export interface RevokedRefreshTokenStore {
  /**
   * Consomme atomiquement `ancienJti` et crée `nouveauJti` dans la même
   * famille. La famille est révoquée si l'ancien jeton est absent ou invalide.
   */
  rotationner(
    ancienJti: string,
    nouveauJti: string,
    familyId: string,
    utilisateurId: string,
    expiresAt: Date,
  ): Promise<boolean>;
  revokeFamily(familyId: string): Promise<void>;
  /**
   * Indique si un jti est révoqué, inconnu ou appartient à une autre famille.
   */
  isRevoked(jti: string, familyId: string): Promise<boolean>;
  /**
   * Enregistre un jti fraîchement émis (connexion) comme session active de sa
   * famille. Sans cet enregistrement, une rotation ne peut pas distinguer un
   * jeton légitime d'un jeton inconnu présenté pour rejeu.
   */
  creerSession(
    jti: string,
    familyId: string,
    utilisateurId: string,
    expiresAt: Date,
  ): Promise<void>;
}

/**
 * Store en mémoire destiné aux tests unitaires.
 *
 * Il reproduit fidèlement la sémantique du store PostgreSQL :
 * - un jti actif est consommé par la rotation et son successeur est créé dans
 *   la même famille ;
 * - présenter un jti inconnu, déjà consommé ou appartenant à une autre famille
 *   constitue un rejeu : la famille entière est révoquée ;
 * - `isRevoked` reflète l'état réel de la session (jamais de faux positif sur
 *   un jti actif de la bonne famille).
 */
@Injectable()
export class InMemoryRevokedRefreshTokenStore implements RevokedRefreshTokenStore {
  /** Sessions actives : jti → famille et utilisateur. */
  private readonly sessions = new Map<string, { familyId: string; utilisateurId: string }>();

  /** Familles révoquées (rejeu détecté, déconnexion, désactivation). */
  private readonly famillesRevoquees = new Set<string>();

  async rotationner(
    ancienJti: string,
    nouveauJti: string,
    familyId: string,
    utilisateurId: string,
    expiresAt: Date,
  ): Promise<boolean> {
    void expiresAt;
    if (this.famillesRevoquees.has(familyId)) {
      return false;
    }
    const session = this.sessions.get(ancienJti);
    if (!session || session.familyId !== familyId) {
      // Rejeu : le jti est inconnu, déjà consommé ou d'une autre famille.
      await this.revokeFamily(familyId);
      return false;
    }
    // Consommation atomique : l'ancien jti disparaît, le nouveau est créé.
    this.sessions.delete(ancienJti);
    this.sessions.set(nouveauJti, { familyId, utilisateurId });
    return true;
  }

  async revokeFamily(familyId: string): Promise<void> {
    this.famillesRevoquees.add(familyId);
    for (const [jti, session] of this.sessions) {
      if (session.familyId === familyId) {
        this.sessions.delete(jti);
      }
    }
  }

  async isRevoked(jti: string, familyId: string): Promise<boolean> {
    if (this.famillesRevoquees.has(familyId)) {
      return true;
    }
    const session = this.sessions.get(jti);
    if (!session) {
      return true;
    }
    return session.familyId !== familyId;
  }

  async creerSession(
    jti: string,
    familyId: string,
    utilisateurId: string,
    expiresAt: Date,
  ): Promise<void> {
    void expiresAt;
    this.sessions.set(jti, { familyId, utilisateurId });
  }
}
