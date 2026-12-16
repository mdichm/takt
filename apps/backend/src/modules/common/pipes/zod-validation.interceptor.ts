// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Intercepteur global de validation Zod
// Fichier : apps/backend/src/modules/common/pipes/zod-validation.interceptor.ts
// Ticket : TAKT-L17-06 — GG-05, REC-DEMO-01..05
//
// Rôle : valider les entrées externes (corps, query string, paramètres de
// route) avec les schémas Zod partagés attachés à la route via
// `@ZodValidation()`, et remplacer les valeurs reçues par les valeurs
// coercées par le schéma.
//
// L'intercepteur est utilisé (et non un pipe global) car un pipe global ne
// reçoit que le type du paramètre : il ne peut pas retrouver le gestionnaire
// de la route, donc les schémas n'étaient jamais appliqués et les entrées
// invalides atteignaient Prisma (HTTP 500 au lieu de 400).
// ============================================================================

import { BadRequestException, CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import type { ZodType } from 'zod';
import { schemasDeRoute } from './zod-validation.decorator';
import { formaterErreursZod } from './zod-error';

/** Requête HTTP minimaliste manipulée par l'intercepteur. */
interface RequeteValidee {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

@Injectable()
export class ZodValidationInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const schemas = schemasDeRoute(context.getHandler());
    if (!schemas) {
      return next.handle();
    }

    const requete = context.switchToHttp().getRequest<RequeteValidee>();

    this.valider(schemas.params, requete.params, 'params', requete);
    this.valider(schemas.query, requete.query ?? {}, 'query', requete);
    this.valider(schemas.body, requete.body, 'body', requete);

    return next.handle();
  }

  /**
   * Valide une source d'entrée et y remplace la valeur par sa version coercée.
   *
   * @throws BadRequestException 400 `VALIDATION_ERROR` si la valeur est invalide.
   */
  private valider(
    schema: ZodType | undefined,
    valeur: unknown,
    source: 'body' | 'query' | 'params',
    requete: RequeteValidee,
  ): void {
    if (!schema) {
      return;
    }

    const resultat = schema.safeParse(valeur);
    if (!resultat.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        details: formaterErreursZod(resultat.error),
      });
    }

    if (source === 'body') {
      requete.body = resultat.data;
    } else if (source === 'query') {
      requete.query = resultat.data;
    } else {
      requete.params = resultat.data;
    }
  }
}
