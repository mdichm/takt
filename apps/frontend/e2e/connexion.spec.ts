// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { expect, test } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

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

test('le formulaire de connexion s\xe9affiche et le bouton se d\xe9sactive quand le formulaire est invalide', async ({
  page,
}) => {
  const reponse = await page.goto('/login', { waitUntil: 'networkidle' });
  expect(reponse?.status()).toBe(200);

  const email = page.getByRole('textbox', { name: /adresse e-mail/i });
  const motDePasse = page.getByRole('textbox', { name: /mot de passe/i });
  const bouton = page.getByRole('button', { name: /se connecter/i });

  await expect(email).toBeVisible();
  await expect(motDePasse).toBeVisible();
  await expect(bouton).toBeDisabled();

  // Remplissage des champs : le bouton devient actif.
  await email.fill('alice@takt.fr');
  await motDePasse.fill('motdepasse123');
  await expect(bouton).not.toBeDisabled();
});

test('le pied de page affiche la version et le lien RGPD', async ({ page }) => {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await expect(page.getByText(/TAKT v0\.1/)).toBeVisible();
  await expect(page.getByRole('link', { name: /mentions RGPD/i })).toBeVisible();
});

test('la déconnexion révoque le refresh token et empêche son renouvellement', async ({
  page,
  request,
}) => {
  test.skip(
    lireMotDePasseSeed().length === 0,
    "SEED_DEMO_PASSWORD absent : la révocation E2E n'est pas exécutée.",
  );
  const motDePasse = lireMotDePasseSeed();

  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.locator('#input-email').fill('admin@takt.internal');
  await page.locator('#input-mot-de-passe').fill(motDePasse);
  await page.locator('form#formulaire-connexion button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 });

  const cookiesAvant = await page.context().cookies();
  expect(cookiesAvant.some((cookie) => cookie.name === 'refreshToken')).toBe(true);

  await page.getByTestId('deconnexion').click();
  await page.waitForURL('**/login');

  const cookiesApres = await page.context().cookies();
  expect(cookiesApres.some((cookie) => cookie.name === 'refreshToken')).toBe(false);

  const reponseRefresh = await request.post('/api/v1/auth/refresh', { data: {} });
  expect(reponseRefresh.status()).toBe(401);
});
