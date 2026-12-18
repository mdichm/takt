// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';

describe('@takt/solver-client — chargement ESM', () => {
  it('expose son index public sans import relatif sans extension', async () => {
    const module = await import('../src/index.js');
    expect(module.SolverClient).toBeTypeOf('function');
    expect(module.SolverError).toBeTypeOf('function');
  });
});
