// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { test } from '@playwright/test';

test('diagnostic page de connexion', async ({ page }) => {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  const html = await page.content();
  console.log('=== HTML BODY (premiers 3000 chars) ===');
  console.log(html.substring(0, 3000));
  console.log('=== URL :', page.url());
  console.log('=== Titre :', await page.title());
  // Cherche les inputs
  const inputs = await page.locator('input').all();
  console.log('=== Nombre d inputs :', inputs.length);
  for (const input of inputs) {
    console.log('  input:', await input.getAttribute('id'), await input.getAttribute('type'), await input.getAttribute('placeholder'));
  }
  // Cherche les formulaires
  const forms = await page.locator('form').all();
  console.log('=== Nombre de formulaires :', forms.length);
  for (const form of forms) {
    console.log('  form id:', await form.getAttribute('id'));
  }
  await page.screenshot({ path: '/tmp/diag-login.png', fullPage: true });
});
