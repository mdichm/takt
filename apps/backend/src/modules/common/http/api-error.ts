// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Catalogue d'erreurs HTTP
// Fichier : apps/backend/src/modules/common/http/api-error.ts
// Ticket : TAKT-L01-03 — ST_TAKT §3.4, GG-06
//
// Règle : les réponses d'erreur sont limitées à ces 8 codes. Toute autre
// situation est ramenée à INTERNAL_ERROR.
// ============================================================================

import { HttpException } from '@nestjs/common';

/** Catalogue officiel des codes d'erreur de l'API (ST_TAKT §3.4). */
export const CODES_ERREUR_API = {
  BAD_REQUEST: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'WORKFLOW_INVALID_TRANSITION',
  LOCKED: 'SEANCE_LOCKED',
  TOO_MANY_REQUESTS: 'RATE_LIMITED',
  INTERNAL: 'INTERNAL_ERROR',
} as const;

/** Code d'erreur métier exposé dans l'enveloppe `{ data, error, meta }`. */
export type CodeErreurApi = (typeof CODES_ERREUR_API)[keyof typeof CODES_ERREUR_API];

/** Corps d'erreur transporté par une `ApiError`. */
interface CorpsErreurApi {
  code: CodeErreurApi;
  message?: string;
  details?: unknown;
}

/**
 * Erreur API métier refusée par NestJS.
 * Son code est nécessairement issu du catalogue ST_TAKT §3.4.
 */
export class ApiError extends HttpException {
  constructor(
    readonly code: CodeErreurApi,
    status: number,
    message?: string,
    readonly details?: unknown,
  ) {
    if (!estCodeErreurApi(code)) {
      throw new Error('Code d’erreur API hors catalogue');
    }

    const corps: CorpsErreurApi = { code };
    if (message !== undefined) {
      corps.message = message;
    }
    if (details !== undefined) {
      corps.details = details;
    }

    super(corps, status);
  }
}

/** Correspondance entre code HTTP et code métier du catalogue. */
const CORRESPONDANCE_STATUT: Readonly<Record<number, CodeErreurApi>> = {
  400: CODES_ERREUR_API.BAD_REQUEST,
  401: CODES_ERREUR_API.UNAUTHORIZED,
  403: CODES_ERREUR_API.FORBIDDEN,
  404: CODES_ERREUR_API.NOT_FOUND,
  409: CODES_ERREUR_API.CONFLICT,
  423: CODES_ERREUR_API.LOCKED,
  429: CODES_ERREUR_API.TOO_MANY_REQUESTS,
  500: CODES_ERREUR_API.INTERNAL,
};

/**
 * Traduit un code HTTP en code métier du catalogue.
 * Les statuts absents du catalogue (502, 503, 504…) sont ramenés à
 * `INTERNAL_ERROR` afin de ne jamais exposer un code hors specification.
 */
export function codeErreurPourStatut(statut: number): CodeErreurApi {
  return CORRESPONDANCE_STATUT[statut] ?? CODES_ERREUR_API.INTERNAL;
}

/** Vérifie qu'une valeur appartient bien au catalogue des 8 codes d'erreur. */
export function estCodeErreurApi(valeur: unknown): valeur is CodeErreurApi {
  return (
    typeof valeur === 'string' && Object.values(CODES_ERREUR_API).includes(valeur as CodeErreurApi)
  );
}
