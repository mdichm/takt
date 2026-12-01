// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Résolution des secrets (fichiers *_FILE et variables d'environnement)
// Fichier : apps/backend/src/config/secrets.ts
// Ticket : TAKT-L11-03
//
// Convention de nommage : pour chaque variable sensible NOM, le fichier
// NOM_FILE contient le chemin vers un fichier dont le contenu est la valeur
// effective. readSecret() privilégie NOM_FILE, fallback sur NOM.
//
// Aucune valeur de secret n'est jamais journalisee.
// ============================================================================

import { readFileSync } from 'fs';

/**
 * Liste des variables sensibles supportees par la resolution *_FILE.
 * Ces variables peuvent etre fournies soit directement (NOM), soit via un
 * fichier dont le chemin est donne par NOM_FILE (convention Docker secrets).
 */
const VARIABLES_SECRETS = [
  'DATABASE_URL',
  'POSTGRES_PASSWORD',
  'SMTP_PASSWORD',
  'PGBACKREST_S3_KEY',
  'PGBACKREST_S3_SECRET',
  'GRAFANA_ADMIN_PASSWORD',
] as const;

/**
 * Lit le secret associe a la variable `nom`.
 *
 * Priorite :
 *   1. `NOM_FILE` (chemin vers un fichier lisible) -> contenu du fichier
 *   2. `NOM` (variable d'environnement directe) -> valeur brute
 *
 * Le BOM UTF-8 et les espaces de fin de ligne sont supprimes.
 *
 * Retourne `undefined` si ni `NOM_FILE` ni `NOM` n'est defini (absence
 * deliberate — l'appelant decide si c'est une erreur).
 *
 * @throws Error si le fichier designe par NOM_FILE est illisible ou absent.
 * Aucun secret n'est inclus dans les messages d'erreur (uniquement le nom de
 * la variable / du fichier).
 */
export function readSecret(nom: string): string | undefined {
  const fileVar = `${nom}_FILE`;
  const fichier = process.env[fileVar];
  const direct = process.env[nom];

  if (fichier) {
    try {
      const contenu = readFileSync(fichier, 'utf8');
      return nettoyerValeur(contenu);
    } catch (err) {
      throw new Error(
        `Impossible de lire le fichier secret pour ${nom} (${fichier}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  if (direct !== undefined && direct !== '') {
    return nettoyerValeur(direct);
  }

  return undefined;
}

/**
 * Supprime un eventuel BOM UTF-8 et les espaces de fin de ligne.
 */
function nettoyerValeur(valeur: string): string {
  return valeur.replace(/^\uFEFF/, '').trim();
}

/**
 * Resout toutes les variables sensibles presentes dans `env` en remplacant
 * chaque `NOM` par la valeur effective lue depuis `NOM_FILE` (prioritaire) ou
 * `NOM` lui-meme.
 *
 * Les variables absentes de `env` sont ignorees (non en erreur).
 *
 * Retourne une copie de `env` avec les secrets resolus. L'objet d'origine
 * n'est pas mute.
 */
export function resoudreSecrets(
  env: Record<string, string | undefined>,
): Record<string, string> {
  const resolu: Record<string, string> = {};

  for (const [cle, valeur] of Object.entries(env)) {
    if (valeur === undefined) {
      continue;
    }
    resolu[cle] = valeur;
  }

  for (const nom of VARIABLES_SECRETS) {
    const secret = readSecret(nom);
    if (secret !== undefined) {
      resolu[nom] = secret;
    }
  }

  return resolu;
}
