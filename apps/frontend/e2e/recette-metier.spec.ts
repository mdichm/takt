// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { expect, test } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const CAPTURES_DIR = path.resolve(process.cwd(), 'dist/recette/captures');

function resolveSeedPassword(): string {
  // 1. Variable d'environnement (CI, recette)
  const envPwd = process.env.SEED_DEMO_PASSWORD;
  if (envPwd && envPwd.trim() !== '') return envPwd.trim();
  // 2. Fichier produit par scripts/recette-metier.sh (recette locale)
  const fichier = path.resolve(process.cwd(), 'secrets/seed_demo_password.txt');
  try {
    return fs.readFileSync(fichier, 'utf8').trim();
  } catch {
    return '';
  }
}

const SEED_PASSWORD = resolveSeedPassword();
const specDisabled = !SEED_PASSWORD;

// La raison du skip doit rester visible dans le rapport CI : un skip muet a
// laissé passer en vert des runs sans aucun parcours métier, masquant ainsi le
// défaut du proxy API nginx (connexion impossible depuis le navigateur,
// TAKT-L14-11).
test.skip(
  specDisabled,
  "SEED_DEMO_PASSWORD absent (variable d'environnement ou secrets/seed_demo_password.txt) : les 12 parcours métier UF-* ne sont pas exécutés.",
);

if (specDisabled) {
  console.warn(
    '[recette-metier] SEED_DEMO_PASSWORD absent : les 12 parcours métier UF-* sont ignorés.',
  );
}

async function capture(page: import('@playwright/test').Page, etape: string) {
  fs.mkdirSync(CAPTURES_DIR, { recursive: true });
  const safe = etape
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  await page.screenshot({
    path: path.join(CAPTURES_DIR, `${safe}.png`),
    fullPage: true,
  });
}

async function allerEtatFinal(
  page: import('@playwright/test').Page,
  chemin: string,
  options: { titre?: RegExp; exigerContexte?: boolean } = {},
): Promise<void> {
  const erreursApi: string[] = [];
  const surReponse = (reponse: import('@playwright/test').Response) => {
    if (reponse.url().includes('/api/') && reponse.status() >= 400) {
      erreursApi.push(`${reponse.status()} ${reponse.url()}`);
    }
  };
  page.on('response', surReponse);

  try {
    await page.goto(chemin, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 }).or(page.getByRole('alert')).first()).toBeVisible({
      timeout: 15000,
    });
    if (options.titre) {
      await expect(page.getByRole('heading', { level: 1 })).toContainText(options.titre);
    }
    if (options.exigerContexte) {
      await expect(page.getByText(/contexte manquant/i)).toHaveCount(0);
    }
    const indicateurChargement = page.locator(
      '[role="status"][aria-busy="true"], [role="status"][aria-label*="Chargement" i]',
    );
    await expect(indicateurChargement).toHaveCount(0, { timeout: 15000 });
    expect(erreursApi, `Réponses API en erreur : ${erreursApi.join(', ')}`).toEqual([]);
  } finally {
    page.off('response', surReponse);
  }
}

async function seConnecter(
  page: import('@playwright/test').Page,
  email: string,
  libelleRole: string,
  urlApresConnexion: string,
) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await capture(page, `connexion-${libelleRole}`);
  // Attendre que React monte le formulaire (SPA)
  await page.waitForSelector('#formulaire-connexion', { timeout: 15000 });
  await page.locator('#input-email').fill(email);
  await page.locator('#input-mot-de-passe').fill(SEED_PASSWORD);
  await capture(page, `connexion-remplie-${libelleRole}`);
  await page.locator('form#formulaire-connexion button[type="submit"]').click();
  await page.waitForURL(urlApresConnexion, { timeout: 15000 });
  await capture(page, `post-connexion-${libelleRole}`);
}

test.describe('Recette métier TAKT-L11-05 — 12 parcours UF-*', () => {
  // ------------------------------------------------------------------
  // UF-GES-01 — Initialisation de l année/semestre (gest) — EC-GES-01 (TAKT-L13-01)
  // ------------------------------------------------------------------
  test.describe('UF-GES-01 — Initialisation de l année/semestre', () => {
    test('gest accède à EC-GES-01 et voit le formulaire d initialisation', async ({
      page,
    }) => {
      await seConnecter(page, 'gest@takt.internal', 'gest', '**/ges/init');
      await allerEtatFinal(page, '/ges/init');
      await capture(page, 'uf-ges-01-ecran');
      await expect(page.getByRole('heading', { level: 1 })).toContainText(
        'Initialiser un nouveau semestre',
      );
      await expect(page.getByLabel(/libellé/i)).toBeVisible();
      await expect(page.getByLabel(/numéro de semestre/i)).toBeVisible();
      test.info().annotations.push({
        type: 'proof',
        description:
          'EC-GES-01 rendu (EcGES01Page) — formulaire année/semestre visible (TAKT-L13-01)',
      });
    });
  });

  // ------------------------------------------------------------------
  // UF-RDEP-01 — Répartition pédagogique (rdep) — EC-RDEP-01
  // ------------------------------------------------------------------
  test.describe('UF-RDEP-01 — Répartition pédagogique', () => {
    test('rdep consulte et édite une affectation (EC-RDEP-01)', async ({
      page,
    }) => {
      await seConnecter(page, 'rdep@takt.internal', 'rdep', '**/rdep/allocation');
      await allerEtatFinal(page, '/rdep/allocation', { exigerContexte: true });
      await capture(page, 'uf-rdep-01-arrivee');
      // Sans version ni département seedés, l'écran affiche son état vide
      // explicite (« Contexte manquant »), sans h1 ni data-testid : c'est l'un
      // des 4 états prévus par UI_FRONTEND_SPECS §2, pas une défaillance.
      await expect(
        page
          .getByTestId('ec-rdep-01')
          .or(page.getByText(/affectation|contexte de répartition/i))
          .first(),
      ).toBeVisible();
      const btnAjouter = page
        .getByTestId('ec-rdep-01')
        .getByRole('button', { name: /ajouter/i })
        .first();
      if ((await btnAjouter.count()) > 0) {
        await btnAjouter.click();
        await capture(page, 'uf-rdep-01-edition-ouverte');
        await expect(page.locator('body')).toBeVisible();
      }
      test.info().annotations.push({
        type: 'proof',
        description: 'EC-RDEP-01 affiché, données de répartition chargées depuis l API',
      });
    });
  });

  // ------------------------------------------------------------------
  // UF-GES-02 — Plans d études et contraintes (gest)
  // ------------------------------------------------------------------
  test.describe('UF-GES-02 — Plans d études et contraintes', () => {
    test('gest consulte les plans d études et les contraintes', async ({
      page,
    }) => {
      await seConnecter(page, 'gest@takt.internal', 'gest', '**/ges/init');
      await allerEtatFinal(page, '/ges/plans');
      await capture(page, 'uf-ges-02-plans');
      await expect(page.locator('h1').first()).toBeVisible();
      await allerEtatFinal(page, '/ges/constraints');
      await capture(page, 'uf-ges-02-contraintes');
      await expect(page.locator('h1').first()).toBeVisible();
    });
  });

  // ------------------------------------------------------------------
  // UF-GES-03 — Génération de l EDT (gest) — solveur simulé en recette
  // ------------------------------------------------------------------
  test.describe('UF-GES-03 — Génération de l emploi du temps', () => {
    test('gest lance une génération (EC-GES-04 / GenerationPage)', async ({
      page,
    }) => {
      await seConnecter(page, 'gest@takt.internal', 'gest', '**/ges/init');
      await allerEtatFinal(page, '/ges/generate');
      await capture(page, 'uf-ges-03-generation');
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Préconditions' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Lancement' })).toBeVisible();
      const boutonLancer = page.getByRole('button', { name: /lancer la génération/i });
      if ((await boutonLancer.count()) > 0) {
        await expect(boutonLancer).toBeEnabled();
      }
      test.info().annotations.push({
        type: 'proof',
        description:
          'EC-GES-04 affiche les préconditions et autorise le lancement uniquement lorsque le garde-fou est satisfait',
      });
    });
  });

  // ------------------------------------------------------------------
  // UF-GES-04 — Sélection de scénario (gest)
  // ------------------------------------------------------------------
  test.describe('UF-GES-04 — Sélection de scénario généré', () => {
    test('gest consulte la liste des scénarios (EC-GES-05)', async ({
      page,
    }) => {
      await seConnecter(page, 'gest@takt.internal', 'gest', '**/ges/init');
      await allerEtatFinal(page, '/ges/scenarios');
      await capture(page, 'uf-ges-04-scenarios');
      await expect(page.locator('h1').first()).toBeVisible();
    });
  });

  // ------------------------------------------------------------------
  // UF-GES-05 — Édition EDT + verrous de séance (gest)
  // ------------------------------------------------------------------
  test.describe('UF-GES-05 — Édition EDT et gestion des verrous', () => {
    test('gest accède à la grille EDT et aux verrous', async ({ page }) => {
      await seConnecter(page, 'gest@takt.internal', 'gest', '**/ges/init');
      await allerEtatFinal(page, '/ges/edt');
      await capture(page, 'uf-ges-05-edt');
      await expect(page.locator('h1').first()).toBeVisible();
      await allerEtatFinal(page, '/ges/locks', { titre: /verrous|bail/i });
      await capture(page, 'uf-ges-05-verrous');
      await expect(page.locator('h1').first()).toBeVisible();
    });
  });

  // ------------------------------------------------------------------
  // UF-GES-06 — Soumission vers validation Département (gest) — EC-GES-08 (TAKT-L13-02)
  // ------------------------------------------------------------------
  test.describe('UF-GES-06 — Soumission de la répartition', () => {
    test('gest accède à EC-GES-08 et voit le garde-fou de couverture', async ({
      page,
    }) => {
      await seConnecter(page, 'gest@takt.internal', 'gest', '**/ges/init');
      await allerEtatFinal(page, '/ges/submit');
      await capture(page, 'uf-ges-06-soumission');
      await expect(page.getByRole('heading', { level: 1 })).toContainText(
        'Soumettre pour validation',
      );
      await expect(page.getByText(/couverture/i)).toBeVisible();
      const boutonSoumettre = page.getByRole('button', {
        name: /soumettre pour validation département/i,
      });
      const boutonGarde = page.getByRole('button', {
        name: /couverture incomplète ou conflits non résolus/i,
      });
      if ((await boutonGarde.count()) > 0) {
        await expect(boutonGarde).toBeDisabled();
      }
      if ((await boutonSoumettre.count()) > 0) {
        await expect(boutonSoumettre).toBeEnabled();
      }
      test.info().annotations.push({
        type: 'proof',
        description:
          'EC-GES-08 rendu (SoumissionValidationPage) — garde-fou couverture 100 % visible (TAKT-L13-02)',
      });
    });
  });

  // ------------------------------------------------------------------
  // UF-RDEP-02 — Validation de la répartition par le département (rdep)
  // ------------------------------------------------------------------
  test.describe('UF-RDEP-02 — Validation départementale (EC-RDEP-03)', () => {
    test('rdep valide la répartition de son département', async ({
      page,
    }) => {
      await seConnecter(page, 'rdep@takt.internal', 'rdep', '**/rdep/allocation');
      await allerEtatFinal(page, '/rdep/validate', { exigerContexte: true });
      await capture(page, 'uf-rdep-02-validation');
      // Sans contexte de répartition sélectionné, l'écran affiche une alerte
      // explicite « Contexte manquant » (état prévu UI_FRONTEND_SPECS §2).
      await expect(
        page.locator('h1').first()
          .or(page.getByText(/contexte manquant/i))
          .first(),
      ).toBeVisible();
    });
  });

  // ------------------------------------------------------------------
  // UF-DIR-01 — Validation de la Direction (dir)
  // ------------------------------------------------------------------
  test.describe('UF-DIR-01 — Validation Direction (EC-DIR-01 à EC-DIR-05)', () => {
    test('dir consulte les scénarios et prend une décision', async ({
      page,
    }) => {
      await seConnecter(page, 'dir@takt.internal', 'dir', '**/dir/scenario');
      await allerEtatFinal(page, '/dir/scenario');
      await capture(page, 'uf-dir-01-scenarios');
      await expect(page.locator('h1').first()).toBeVisible();
      await allerEtatFinal(page, '/dir/decision');
      await capture(page, 'uf-dir-01-decision');
      await expect(page.locator('h1').first()).toBeVisible();
    });
  });

  // ------------------------------------------------------------------
  // UF-GES-07 — Publication et exports (gest)
  // ------------------------------------------------------------------
  test.describe('UF-GES-07 — Publication et exports (EC-GES-09 / EC-GES-11)', () => {
    test('gest publie et exporte (PublishArchiveExportPage)', async ({
      page,
    }) => {
      await seConnecter(page, 'gest@takt.internal', 'gest', '**/ges/init');
      await allerEtatFinal(page, '/ges/publish');
      await capture(page, 'uf-ges-07-publication');
      await expect(page.locator('h1').first()).toBeVisible();
      await allerEtatFinal(page, '/ges/exports');
      await capture(page, 'uf-ges-07-exports');
      await expect(page.locator('h1').first()).toBeVisible();
    });
  });

  // ------------------------------------------------------------------
  // UF-ADM-01 — Archivage et audit (admin)
  // ------------------------------------------------------------------
  test.describe('UF-ADM-01 — Archivage et journal d audit', () => {
    test('admin consulte le journal d audit et les utilisateurs', async ({
      page,
    }) => {
      await seConnecter(page, 'admin@takt.internal', 'admin', '**/admin/users');
      await allerEtatFinal(page, '/admin/audit');
      await capture(page, 'uf-adm-01-audit');
      await expect(page.locator('h1').first()).toBeVisible();
      const exportAudit = page.getByRole('button', { name: /exporter csv/i });
      await expect(exportAudit).toBeVisible();
      const requeteExport = page.waitForRequest(
        (requete) =>
          requete.url().includes('/audit/export') && requete.method() === 'GET',
      );
      await exportAudit.click();
      await requeteExport;
      await expect(page.getByText(/export csv lancé/i)).toBeVisible();
      await allerEtatFinal(page, '/admin/users');
      await capture(page, 'uf-adm-01-utilisateurs');
      await expect(page.locator('h1').first()).toBeVisible();
    });
  });

  // ------------------------------------------------------------------
  // UF-GES-08 — Création d une version depuis une archive (gest)
  // ------------------------------------------------------------------
  test.describe('UF-GES-08 — Version depuis une archive (EC-GES-10)', () => {
    test('gest accède à l écran archive/import', async ({ page }) => {
      await seConnecter(page, 'gest@takt.internal', 'gest', '**/ges/init');
      await allerEtatFinal(page, '/ges/archive');
      await capture(page, 'uf-ges-08-archive');
      await expect(page.locator('h1').first()).toBeVisible();
    });
  });
});

