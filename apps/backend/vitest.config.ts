// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.spec.ts', 'src/**/*.test.ts'],
    exclude: ['src/**/*.integration.test.ts'],
    testTimeout: 10_000,
    // Seuil de blocage CONFORME TESTS.md §8.1 (coverage >= 80 %, unitaires).
    // Les services critiques (auth, workflow, conflict, bail, generation)
    // visent 100 % branches (regle globale) ; le seuil global est calibre a 80%
    // en attendant une mesure de base fiable (pas de @vitest/coverage-v8 installe).
    coverage: {
      provider: 'v8',
      thresholds: {
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
      },
    },
  },
});
