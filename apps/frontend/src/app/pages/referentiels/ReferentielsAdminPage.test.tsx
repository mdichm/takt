// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const cheminPage = resolve(process.cwd(), 'src/app/pages/referentiels/ReferentielsAdminPage.tsx');

describe('configuration des référentiels', () => {
  it('appelle la route backend documentée des types d’enseignement', () => {
    const source = readFileSync(cheminPage, 'utf8');
    expect(source).toContain("endpoint: '/referentiels/type-enseignements'");
    expect(source).not.toContain("endpoint: '/referentiels/types-enseignement'");
  });
});
