// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Intercepteur de normalisation des query params Zod
// Fichier : apps/backend/src/modules/common/pipes/zod-query.interceptor.ts
// Ticket : TAKT-L14-12
//
// Rôle : avant l'exécution du contrôleur, remplace `req.query` par les valeurs
// coercées par le schéma Zod associé à la route (via `@ZodValidation({ query })`).
// Cela garantit que les contrôleurs utilisant `@Req()` reçoivent des nombres
// pour `page`/`pageSize` au lieu de strings, évitant les erreurs Prisma
// `Expected Int, provided String`.
// ============================================================================

import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { schemasDeRoute } from './zod-validation.decorator';

@Injectable()
export class ZodQueryInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const handler = context.getHandler();
    const schemas = schemasDeRoute(handler);

    if (schemas?.query) {
      const requete = context.switchToHttp().getRequest();
      const resultat = schemas.query.safeParse(requete.query ?? {});

      if (resultat.success) {
        // Remplace la query brute par les valeurs coercées (page, pageSize en number)
        requete.query = resultat.data;
      }
      // En cas d'échec, on laisse le pipe global `ZodValidationPipe` produire
      // l'erreur 400 normalisée.
    }

    return next.handle();
  }
}