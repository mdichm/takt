// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Tests unitaires de l'intercepteur global de validation Zod
// Fichier : apps/backend/src/modules/common/pipes/zod-validation.interceptor.spec.ts
// Ticket : TAKT-L17-06 — GG-05, REC-DEMO-01..05
// ============================================================================

import { describe, expect, it } from 'vitest';
import { BadRequestException, CallHandler, ExecutionContext } from '@nestjs/common';
import { Observable, of } from 'rxjs';
import { z } from 'zod';
import { ZodValidation } from './zod-validation.decorator';
import { ZodValidationInterceptor } from './zod-validation.interceptor';

const SchemaUtilisateur = z.object({
  email: z.string().email('Email invalide'),
  page: z.coerce.number().int().positive(),
});

class ControleurTest {
  @ZodValidation({ body: SchemaUtilisateur })
  creerCorps(): void {
    // Méthode vide : le comportement observé est celui de l'intercepteur.
  }

  @ZodValidation({ query: SchemaUtilisateur })
  lister(): void {
    // Méthode vide : le comportement observé est celui de l'intercepteur.
  }
}

interface RequeteTest {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

function creerContexte(handler: () => void, requete: RequeteTest): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => ControleurTest,
    switchToHttp: () => ({ getRequest: () => requete }),
  } as unknown as ExecutionContext;
}

const suivant: CallHandler = { handle: () => of('ok') as Observable<unknown> };

describe('ZodValidationInterceptor', () => {
  it('laisse passer la requête si aucun schéma n’est attaché à la route', () => {
    const intercepteur = new ZodValidationInterceptor();
    const requete: RequeteTest = { body: { libre: true } };
    const contexte = creerContexte(() => undefined, requete);

    expect(intercepteur.intercept(contexte, suivant)).toBeDefined();
    expect(requete.body).toEqual({ libre: true });
  });

  it('valide le corps de la requête et rejette une valeur invalide en 400', () => {
    const intercepteur = new ZodValidationInterceptor();
    const requete: RequeteTest = { body: { email: 'pas-un-email', page: '1' } };
    const contexte = creerContexte(ControleurTest.prototype.creerCorps, requete);

    expect(() => intercepteur.intercept(contexte, suivant)).toThrow(BadRequestException);
  });

  it('remplace la query string par les valeurs coercées par le schéma', () => {
    const intercepteur = new ZodValidationInterceptor();
    const requete: RequeteTest = { query: { email: 'contact@takt.internal', page: '2' } };
    const contexte = creerContexte(ControleurTest.prototype.lister, requete);

    intercepteur.intercept(contexte, suivant);

    expect(requete.query).toEqual({ email: 'contact@takt.internal', page: 2 });
  });

  it('rejette une query string invalide avec le code VALIDATION_ERROR', () => {
    const intercepteur = new ZodValidationInterceptor();
    const requete: RequeteTest = { query: { email: 'pas-un-email', page: '1' } };
    const contexte = creerContexte(ControleurTest.prototype.lister, requete);

    let exception: unknown;
    try {
      intercepteur.intercept(contexte, suivant);
    } catch (err: unknown) {
      exception = err;
    }

    expect(exception).toBeInstanceOf(BadRequestException);
    const reponse = (exception as BadRequestException).getResponse() as {
      code: string;
      details: { champ: string; message: string }[];
    };
    expect(reponse.code).toBe('VALIDATION_ERROR');
    expect(reponse.details[0]!.champ).toBe('email');
  });
});
