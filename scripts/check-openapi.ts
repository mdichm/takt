// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Vérifie que `docs/openapi.yaml` est synchronisé avec les routes NestJS.
 *
 * Usage :
 *   pnpm check-openapi          vérifie la synchronisation ;
 *   pnpm check-openapi --write  régénère le contrat committé.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RACINE = resolve(import.meta.dirname, '..');
const SPEC_COMMITTEE = join(RACINE, 'docs/openapi.yaml');
const GENERATEUR_BACKEND = join(RACINE, 'apps/backend/dist/modules/common/openapi/openapi-generator.js');

async function executerBackend(): Promise<string> {
  // Le backend NestJS a besoin d'un répertoire pour les clés JWT (HS256/RS256).
  const jwtDir = process.env.JWT_KEYS_DIRECTORY ?? '/tmp/takt-test-jwt';
  if (!existsSync(jwtDir)) {
    mkdirSync(jwtDir, { recursive: true });
  }

  // Génère une paire de clés RSA temporaire pour que les services auth/export
  // puissent s'instancier (clés lues au démarrage par ExportUrlService/TokenService).
  const { generateKeyPairSync } = await import('node:crypto');
  const paireCles = generateKeyPairSync('rsa', { modulusLength: 2048 });
  writeFileSync(
    join(jwtDir, `${process.env.JWT_ACTIVE_KEY_ID ?? 'active'}.private.pem`),
    paireCles.privateKey.export({ type: 'pkcs8', format: 'pem' }),
  );
  writeFileSync(
    join(jwtDir, `${process.env.JWT_ACTIVE_KEY_ID ?? 'active'}.public.pem`),
    paireCles.publicKey.export({ type: 'spki', format: 'pem' }),
  );

  // Génère le document OpenAPI directement (pas de processus séparé, pas de
  // process.exit). NestFactory.close() est appelé par le générateur à la fin.
  const { genererDocumentOpenApi } = await import(GENERATEUR_BACKEND);
  return await genererDocumentOpenApi();
}

async function main(): Promise<void> {
  if (!existsSync(GENERATEUR_BACKEND)) {
    throw new Error('Générateur OpenAPI introuvable : exécuter `pnpm --filter @takt/backend build`');
  }
  if (!existsSync(SPEC_COMMITTEE)) {
    throw new Error('Contrat OpenAPI committé introuvable : docs/openapi.yaml');
  }

  const genere = await executerBackend();
  const commitee = readFileSync(SPEC_COMMITTEE, 'utf8');

  if (process.argv.includes('--write')) {
    writeFileSync(SPEC_COMMITTEE, genere, 'utf8');
    console.log('✓ docs/openapi.yaml régénéré');
    return;
  }

  if (genere !== commitee) {
    const lignesGenerees = genere.split('\n');
    const lignesCommittees = commitee.split('\n');
    const divergences: string[] = [];
    const maximum = Math.max(lignesGenerees.length, lignesCommittees.length);

    for (let index = 0; index < maximum; index += 1) {
      if (lignesGenerees[index] !== lignesCommittees[index]) {
        divergences.push(
          `ligne ${index + 1}\n  attendu : ${lignesCommittees[index] ?? '<absent>'}\n  obtenu   : ${lignesGenerees[index] ?? '<absent>'}`,
        );
        if (divergences.length === 20) {
          divergences.push('… divergences supplémentaires omises');
          break;
        }
      }
    }

    console.error('✗ docs/openapi.yaml diverge du code applicatif :');
    console.error(divergences.join('\n'));
    console.error('Régénérer avec : pnpm check-openapi --write');
    process.exitCode = 1;
    return;
  }

  console.log('✓ docs/openapi.yaml est synchronisé avec le code applicatif');
}

(async () => {
  try {
    await main();
  } catch (erreur: unknown) {
    console.error('✗ Vérification OpenAPI impossible', erreur);
    process.exitCode = 1;
  }
})();
