// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Test d'intégration : chargement ESM des moteurs purs en Node
// Fichier : apps/backend/src/modules/planning/moteurs-esm.integration.test.ts
// Ticket : TAKT-L17-06 — REC-DEMO-02, REC-DEMO-03
//
// Les moteurs `@takt/charge-engine` et `@takt/conflict-engine` sont des
// packages ESM importés dynamiquement par le backend CommonJS. Sous Vitest,
// Vite résout ces imports selon ses propres règles : un import relatif sans
// extension `.js` y fonctionne alors qu'il échoue en Node (`ERR_MODULE_NOT_FOUND`)
// et provoque un HTTP 500 sur `/versions/:id/couverture`.
//
// Ce test exécute un vrai processus Node pour vérifier la résolution ESM
// réelle, comme le fait le backend en production.
// ============================================================================

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const RACINE_BACKEND = join(__dirname, '../../..');

function importerEnNode(paquets: string[]): string {
  const script = `
    const paquets = ${JSON.stringify(paquets)};
    for (const paquet of paquets) {
      const module = await import(paquet);
      if (Object.keys(module).length === 0) {
        throw new Error('Module vide : ' + paquet);
      }
    }
    process.stdout.write('ok');
  `;
  return execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: RACINE_BACKEND,
    encoding: 'utf-8',
  });
}

describe('Moteurs purs chargés en ESM par Node (TAKT-L17-06)', () => {
  it('charge @takt/charge-engine et @takt/conflict-engine sans erreur de module', () => {
    expect(importerEnNode(['@takt/charge-engine', '@takt/conflict-engine'])).toBe('ok');
  });

  it('expose les fonctions attendues par le backend', () => {
    const script = `
      const charge = await import('@takt/charge-engine');
      const conflit = await import('@takt/conflict-engine');
      const attendu = [
        typeof charge.computeCouverture === 'function',
        typeof conflit.detectConflicts === 'function',
      ];
      if (!attendu.every(Boolean)) {
        throw new Error('Fonctions attendues absentes');
      }
      process.stdout.write('ok');
    `;
    expect(execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: RACINE_BACKEND,
      encoding: 'utf-8',
    })).toBe('ok');
  });
});
