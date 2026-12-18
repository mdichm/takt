// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const VERSIONS_GENERATION = [
  '00000000-0000-4000-8000-000000000902',
  '00000000-0000-4000-8000-000000000903',
  '00000000-0000-4000-8000-000000000904',
] as const;
const CAPTURES_DIR = path.resolve(process.cwd(), 'dist/recette/captures');

function resolveSeedPassword(): string {
  const envPwd = process.env.SEED_DEMO_PASSWORD;
  if (envPwd && envPwd.trim() !== '') return envPwd.trim();
  try {
    return fs
      .readFileSync(path.resolve(process.cwd(), 'secrets/seed_demo_password.txt'), 'utf8')
      .trim();
  } catch {
    return '';
  }
}

const SEED_PASSWORD = resolveSeedPassword();
const specDisabled = !SEED_PASSWORD;

test.skip(
  specDisabled,
  'SEED_DEMO_PASSWORD absent : la recette de première génération ne peut pas être exécutée.',
);

interface EnveloppeDonnees<T> {
  data: T;
  error: null;
}

async function connecter(
  request: APIRequestContext,
  email: string,
): Promise<string> {
  const reponse = await request.post('/api/v1/auth/login', {
    data: { email, motDePasse: SEED_PASSWORD },
  });
  expect(reponse.status(), await reponse.text()).toBe(200);
  const corps = (await reponse.json()) as EnveloppeDonnees<{ accessToken: string }>;
  return corps.data.accessToken;
}

async function preparerVersionEnBrouillon(
  request: APIRequestContext,
  versionId: string,
): Promise<void> {
  const tokenRdep = await connecter(request, 'rdep@takt.internal');
  const entetes = { Authorization: `Bearer ${tokenRdep}` };

  const transition = await request.post(`/api/v1/versions/${versionId}/transition`, {
    headers: entetes,
    data: { action: 'creerRepartition' },
  });
  expect(transition.status(), await transition.text()).toBe(200);

  const validation = await request.post('/api/v1/repartition/valider', {
    headers: entetes,
    data: { versionId },
  });
  expect(validation.status(), await validation.text()).toBe(200);
}

async function attendreGenerationTerminee(
  request: APIRequestContext,
  token: string,
  versionId: string,
): Promise<{ id: string }> {
  const lancement = await request.post('/api/v1/generations', {
    headers: { Authorization: `Bearer ${token}` },
    data: { versionId },
  });
  expect(lancement.status(), await lancement.text()).toBe(202);
  const generation = (
    (await lancement.json()) as EnveloppeDonnees<{ id: string }>
  ).data;

  await expect
    .poll(
      async () => {
        const reponse = await request.get(
          `/api/v1/generations?versionId=${versionId}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        expect(reponse.status(), await reponse.text()).toBe(200);
        const corps = (await reponse.json()) as EnveloppeDonnees<{
          items: Array<{
            id: string;
            statut: string;
            nombreScenarios: number;
          }>;
        }>;
        const generationCourante = corps.data.items.find(
          (item) => item.id === generation.id,
        );
        return generationCourante?.statut === 'TERMINEE'
          ? generationCourante
          : null;
      },
      { timeout: 90_000, intervals: [500, 1_000, 2_000] },
    )
    .not.toBeNull();

  return generation;
}

async function connecterNavigateur(page: Page): Promise<void> {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('#input-email').fill('gest@takt.internal');
  await page.locator('#input-mot-de-passe').fill(SEED_PASSWORD);
  await page.locator('form#formulaire-connexion button[type="submit"]').click();
  await page.waitForURL('**/ges/init', { timeout: 15_000 });
}

async function capturer(page: Page, nom: string): Promise<void> {
  fs.mkdirSync(CAPTURES_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(CAPTURES_DIR, `${nom}.png`),
    fullPage: true,
  });
}

test.describe('Première génération CP-SAT et adoption', () => {
  test('résout le planning vide, adopte un scénario puis refuse une seconde adoption', async ({
    page,
    request,
  }) => {
    const versionId =
      VERSIONS_GENERATION[test.info().retry] ??
      VERSIONS_GENERATION[VERSIONS_GENERATION.length - 1]!;
    await preparerVersionEnBrouillon(request, versionId);
    const tokenGest = await connecter(request, 'gest@takt.internal');
    const generation = await attendreGenerationTerminee(request, tokenGest, versionId);

    const entetes = { Authorization: `Bearer ${tokenGest}` };
    const scenariosReponse = await request.get(
      `/api/v1/generations/${generation.id}/scenarios`,
      { headers: entetes },
    );
    expect(scenariosReponse.status(), await scenariosReponse.text()).toBe(200);
    const scenarios = (
      (await scenariosReponse.json()) as EnveloppeDonnees<{
        items: Array<{
          id: string;
          selectionne: boolean;
          placements: unknown[];
          sousScores: { coverage: number };
        }>;
      }>
    ).data.items;
    expect(scenarios).toHaveLength(3);
    for (const scenario of scenarios) {
      expect(scenario.placements).toHaveLength(2);
      expect(scenario.sousScores.coverage).toBe(100);
    }

    await connecterNavigateur(page);
    await page.goto(`/ges/scenarios?versionId=${versionId}`, {
      waitUntil: 'domcontentloaded',
    });
    const boutonAdopter = page.getByRole('button', {
      name: 'Adopter ce scénario',
    }).first();
    await expect(boutonAdopter).toBeVisible({ timeout: 15_000 });
    await boutonAdopter.click();
    await expect(page.getByText(/Scénario adopté/i)).toBeVisible({
      timeout: 15_000,
    });
    await capturer(page, 'premiere-generation-adoption');

    const seancesReponse = await request.get(
      `/api/v1/seances?versionId=${versionId}&page=1&pageSize=20`,
      { headers: entetes },
    );
    expect(seancesReponse.status(), await seancesReponse.text()).toBe(200);
    const seances = (
      (await seancesReponse.json()) as EnveloppeDonnees<
        Array<{ nbCreneaux: number }>
      >
    ).data;
    expect(seances).toHaveLength(2);
    expect(
      seances.reduce((total, seance) => total + seance.nbCreneaux * 30, 0),
    ).toBe(240);

    const couvertureReponse = await request.get(
      `/api/v1/versions/${versionId}/couverture`,
      { headers: entetes },
    );
    expect(couvertureReponse.status(), await couvertureReponse.text()).toBe(200);
    const couverture = (
      (await couvertureReponse.json()) as EnveloppeDonnees<{
        tauxGlobal: number;
        estConforme: boolean;
      }>
    ).data;
    expect(couverture.tauxGlobal).toBe(100);
    expect(couverture.estConforme).toBe(true);

    const secondeAdoption = await request.post(
      `/api/v1/generations/${generation.id}/select`,
      {
        headers: entetes,
        data: { scenarioId: scenarios[0]!.id },
      },
    );
    expect(secondeAdoption.status()).toBe(409);

    test.info().annotations.push({
      type: 'proof',
      description:
        'Première génération réelle : 2 séances, 240 minutes, couverture 100 %, adoption réussie et seconde adoption refusée en 409.',
    });
  });
});
