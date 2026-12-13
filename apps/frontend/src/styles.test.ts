// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const styles = readFileSync(resolve(process.cwd(), 'src/styles.css'), 'utf8');

describe('styles globaux — typographie auto-hébergée', () => {
  it('déclare Inter localement et utilise le token de famille de police', () => {
    expect(styles).toContain("font-family: 'Inter'");
    expect(styles).toContain("src: url('/fonts/inter/InterVariable.woff2')");
    expect(styles).toContain('font-family: var(--font-family-base)');
  });
});
