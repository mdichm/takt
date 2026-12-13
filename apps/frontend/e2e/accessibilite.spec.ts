// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { expect, test } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AXE_SOURCE = require.resolve('axe-core/axe.min.js');

interface EcranAxe {
  readonly code: string;
  readonly chemin: string;
  readonly role: 'admin' | 'gest' | 'rdep' | 'dir';
}

interface ViolationAxe {
  readonly id: string;
  readonly impact: string | null;
  readonly help: string;
  readonly nodes: readonly { readonly target: readonly string[] }[];
}

interface ResultatAxe {
  readonly violations: readonly ViolationAxe[];
}

const ECRANS: readonly EcranAxe[] = [
  { code: 'EC-COM-02', chemin: '/dashboard', role: 'admin' },
  { code: 'EC-COM-03', chemin: '/profile', role: 'admin' },
  { code: 'EC-ADM-01', chemin: '/admin/users', role: 'admin' },
  { code: 'EC-ADM-02', chemin: '/admin/referentiels', role: 'admin' },
  { code: 'EC-ADM-03', chemin: '/admin/params', role: 'admin' },
  { code: 'EC-ADM-04', chemin: '/admin/audit', role: 'admin' },
  { code: 'EC-GES-01', chemin: '/ges/init', role: 'gest' },
  { code: 'EC-GES-02', chemin: '/ges/plans', role: 'gest' },
  { code: 'EC-GES-03', chemin: '/ges/constraints', role: 'gest' },
  { code: 'EC-GES-04', chemin: '/ges/generate', role: 'gest' },
  { code: 'EC-GES-05', chemin: '/ges/scenarios', role: 'gest' },
  { code: 'EC-GES-06', chemin: '/ges/edt', role: 'gest' },
  { code: 'EC-GES-07', chemin: '/ges/conflicts', role: 'gest' },
  { code: 'EC-GES-08', chemin: '/ges/submit', role: 'gest' },
  { code: 'EC-GES-09', chemin: '/ges/publish', role: 'gest' },
  { code: 'EC-GES-10', chemin: '/ges/archive', role: 'gest' },
  { code: 'EC-GES-11', chemin: '/ges/exports', role: 'gest' },
  { code: 'EC-GES-12', chemin: '/ges/locks', role: 'gest' },
  { code: 'EC-RDEP-01', chemin: '/rdep/allocation', role: 'rdep' },
  { code: 'EC-RDEP-02', chemin: '/rdep/charges', role: 'rdep' },
  { code: 'EC-RDEP-03', chemin: '/rdep/validate', role: 'rdep' },
  { code: 'EC-RDEP-04', chemin: '/rdep/revalidate', role: 'rdep' },
  { code: 'EC-RDEP-05', chemin: '/rdep/consult', role: 'rdep' },
  { code: 'EC-DIR-01', chemin: '/dir/scenario', role: 'dir' },
  { code: 'EC-DIR-02', chemin: '/dir/decision', role: 'dir' },
  { code: 'EC-DIR-03', chemin: '/dir/reject', role: 'dir' },
  { code: 'EC-DIR-04', chemin: '/dir/archive', role: 'dir' },
  { code: 'EC-DIR-05', chemin: '/dir/exports', role: 'dir' },
];

const THEMES = ['normal', 'ramadan'] as const;

function lireMotDePasseSeed(): string {
  const variable = process.env.SEED_DEMO_PASSWORD;
  if (variable?.trim()) return variable.trim();
  try {
    return fs
      .readFileSync(
        path.resolve(process.cwd(), 'secrets/seed_demo_password.txt'),
        'utf8',
      )
      .trim();
  } catch {
    return '';
  }
}

const MOT_DE_PASSE = lireMotDePasseSeed();
const suiteActive = MOT_DE_PASSE.length > 0;

test.skip(
  !suiteActive,
  "SEED_DEMO_PASSWORD absent : l'audit E2E des 29 écrans n'est pas exécuté.",
);

async function connecter(page: import('@playwright/test').Page, role: string): Promise<void> {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('#input-email').fill(`${role}@takt.internal`);
  await page.locator('#input-mot-de-passe').fill(MOT_DE_PASSE);
  await page.locator('form#formulaire-connexion button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 });
}

async function auditer(page: import('@playwright/test').Page): Promise<ResultatAxe> {
  await page.addScriptTag({ path: AXE_SOURCE });
  return page.evaluate(async () => {
    interface AxeDisponible {
      run: (
        contexte: Document,
        options: { runOnly: { type: 'tag'; values: string[] } },
      ) => Promise<{ violations: ViolationAxe[] }>;
    }
    interface ViolationAxe {
      id: string;
      impact: string | null;
      help: string;
      nodes: { target: string[] }[];
    }
    const axe = (globalThis as unknown as { axe: AxeDisponible }).axe;
    return axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2aa', 'wcag21aa', 'best-practice'],
      },
    });
  });
}

function violationsGraves(resultat: ResultatAxe): readonly ViolationAxe[] {
  return resultat.violations.filter(
    (violation) => violation.impact === 'critical' || violation.impact === 'serious',
  );
}


for (const theme of THEMES) {
  test.describe(`Accessibilité des 29 écrans — thème ${theme}`, () => {
    test('EC-COM-01 — connexion sans violation axe grave ou critique', async ({
      page,
    }) => {
      await page.addInitScript((themeChoisi) => {
        window.localStorage.setItem(
          'takt-theme',
          JSON.stringify({ state: { theme: themeChoisi }, version: 0 }),
        );
      }, theme);
      await page.goto('/login', { waitUntil: 'networkidle' });

      const graves = violationsGraves(await auditer(page));
      expect(graves, JSON.stringify(graves, null, 2)).toEqual([]);
    });

    for (const role of ['admin', 'gest', 'rdep', 'dir'] as const) {
      const ecransRole = ECRANS.filter((ecran) => ecran.role === role);

      test.describe(`Rôle ${role}`, () => {
        test.beforeEach(async ({ page }) => {
          await page.addInitScript((themeChoisi) => {
            window.localStorage.setItem(
              'takt-theme',
              JSON.stringify({ state: { theme: themeChoisi }, version: 0 }),
            );
          }, theme);
          await connecter(page, role);
        });

        for (const ecran of ecransRole) {
          test(`${ecran.code} — ${ecran.chemin} sans violation axe grave ou critique`, async ({
            page,
          }) => {
            await page.goto(ecran.chemin, { waitUntil: 'domcontentloaded' });
            await expect(
              page.getByRole('heading', { level: 1 }).or(page.getByRole('alert')).first(),
            ).toBeVisible({ timeout: 15_000 });

            if (ecran.code === 'EC-COM-03') {
              await expect(page.getByRole('heading', { level: 2 })).toHaveCount(4);
              await expect(page.getByRole('heading', { level: 3 })).toHaveCount(0);
            }

            if (ecran.code === 'EC-ADM-04') {
              const paginationsAudit = page.getByRole('navigation', {
                name: 'Pagination du journal d’audit',
              });
              expect(await paginationsAudit.count()).toBeLessThanOrEqual(1);
            }

            const graves = violationsGraves(await auditer(page));
            expect(graves, JSON.stringify(graves, null, 2)).toEqual([]);
          });
        }
      });
    }
  });
}
