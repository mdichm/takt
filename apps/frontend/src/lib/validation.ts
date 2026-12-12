// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { z, type ZodTypeAny } from 'zod';
import {
  zEnvelope,
  zLogin,
  zPaginationMeta,
  zRefresh,
  type CodeErreurApi,
  type MetaApi,
} from '@takt/contracts';
import { ErreurHttp, type ErreurApi } from './errors';

/** Schéma de la réponse de connexion : { accessToken, utilisateur } dans `data`. */
export const zReponseLogin = zEnvelope(
  z.object({
    accessToken: z.string().min(1, 'Le jeton d’accès est manquant'),
    utilisateur: z.object({
      id: z.string().uuid(),
      email: z.string().email(),
      nom: z.string().min(1),
      prenom: z.string().min(1),
      role: z.string().min(1),
      /** Département rattaché : le backend renvoie `null` pour un utilisateur
       *  sans département (et la clé peut être absente) → nullish, pas optional
       *  seul, qui rejetait `null` et bloquait la connexion (TAKT-L14-11). */
      departementId: z.string().uuid().nullish(),
    }),
  }),
);

/** Schéma de la réponse de rafraîchissement : { accessToken } dans `data`. */
export const zReponseRefresh = zEnvelope(
  z.object({
    accessToken: z.string().min(1, 'Le jeton d’accès est manquant'),
  }),
);

/**
 * Schéma d’une liste paginée.
 *
 * Le contenu `data` peut être un tableau simple ou un objet paginé
 * `{ items, meta }` selon l’endpoint. La normalisation uniforme en
 * `{ items, meta }` est assurée par `normaliserListe`.
 */
export function zReponseListe(items: ZodTypeAny) {
  return zEnvelope(
    z.union([
      z.array(items),
      z.object({ items: z.array(items), meta: zPaginationMeta }),
    ]),
  );
}

/** Réexport des schémas partagés pour usage dans les stores et composants. */
export { zLogin, zRefresh, zPaginationMeta };

export type ReponseLogin = z.infer<typeof zReponseLogin>;
/**
 * Contenu de `data` pour la connexion. C'est le type à passer en paramètre
 * générique à `api.post` : le client HTTP dé-enveloppe déjà la réponse
 * (`{ data: contenu, meta }`), il ne faut pas dé-envelopper une seconde fois
 * dans les pages (TAKT-L14-11).
 */
export type ContenuLogin = NonNullable<ReponseLogin['data']>;
export type ReponseRefresh = z.infer<typeof zReponseRefresh>;
export type ReponseListe = z.infer<ReturnType<typeof zReponseListe>>;

/**
 * Valide une réponse brute du serveur contre un schéma Zod et retourne les
 * données typées. Lève une ErreurApi VALIDATION_ERROR si le corps ne
 * correspond pas à l’enveloppe attendue (GG-05).
 */
export function validerReponseApi<T extends ZodTypeAny>(schema: T, donnees: unknown): z.infer<T> {
  const resultat = schema.safeParse(donnees);
  if (!resultat.success) {
    const details = resultat.error.issues.map((issue) => ({
      chemin: issue.path.join('.'),
      message: issue.message,
    }));
    throw new ErreurHttp('VALIDATION_ERROR', 400, 'La réponse du serveur est invalide.', details);
  }
  return resultat.data;
}

export type { CodeErreurApi, MetaApi, ErreurApi };
