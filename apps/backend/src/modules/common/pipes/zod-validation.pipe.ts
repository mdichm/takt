// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Pipe paramétrique de validation Zod
// Fichier : apps/backend/src/modules/common/pipes/zod-validation.pipe.ts
// Ticket : TAKT-L01-03
// Règle : GG-05 — validation exclusivement via schémas Zod partagés
//          (@takt/contracts), sans class-validator.
//
// Ce pipe sert à la validation explicite d'une query string sur une route
// (`@Query(new ZodQueryPipe(schema))`). La validation globale des entrées
// externes (corps, query, paramètres) est assurée par
// `ZodValidationInterceptor`, seul mécanisme à connaître le gestionnaire de la
// route.
// ============================================================================

import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { ZodType } from 'zod';
import { formaterErreursZod } from './zod-error';

/** Pipe paramétrique validant une query string avec un schéma Zod fourni. */
@Injectable()
export class ZodQueryPipe implements PipeTransform<unknown, unknown> {
  constructor(private readonly schema: ZodType) {}

  transform(valeur: unknown): unknown {
    const resultat = this.schema.safeParse(valeur);

    if (!resultat.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        details: formaterErreursZod(resultat.error),
      });
    }

    return resultat.data;
  }
}
