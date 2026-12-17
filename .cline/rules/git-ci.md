---
paths: []
---

# Git, Branching, CI – workflow TAKT (adapté mono‑poste, inspiré ISAMK)

## 1. Début de session (chaque ticket)

```bash
git fetch --prune
git status -sb
git switch -c feat/TAKT-L<lot>-<nn>-<slug> origin/develop
```

- Nom de branche **exact** : `feat/TAKT-Lxx-nn-<kebab-slug>` (regex `^feat/TAKT-L\d{2}-\d{2}-[a-z0-9-]+$`)
- Branche d'intégration : `develop` ; `main` est réservée à la production et au déploiement.

## 2. Flux de livraison des branches

Le flux de livraison est strictement composé de deux transitions :

- **Par ticket** : `feature → PR → develop`
  - Chaque ticket est développé sur une branche `feat/TAKT-Lxx-nn-<kebab-slug>` créée depuis `develop`.
  - La branche de ticket est fusionnée dans `develop` uniquement par une PR validée par le job `CI gate`.

- **À la fin d'un lot terminé** : `develop → PR → main → squash-merge`
  - La promotion vers `main` est réservée à la validation d'un lot terminé.
  - La PR est créée depuis `develop` vers `main` avec pour base `main` et pour branche source `develop`.
  - Le merge de cette PR de promotion doit être effectué en **squash-merge** afin de conserver un historique linéaire.

```bash
# Promotion d'un lot terminé vers main (depuis develop)
git switch develop
git pull --ff-only origin develop
gh pr create \
  --base main \
  --head develop \
  --title "feat(TAKT-Lxx): livrer le lot Lxx" \
  --body "Lot Lxx terminé. Promotion validée vers main."
gh pr merge --squash
```

## 3. Claim local (sans push)

```bash
# Marquer le ticket « En cours » dans docs/tools/tickets_data.py
python3 docs/tools/build_backlog.py   # régénère artefacts dist/
```

Le claim est **local** : il n'est pas poussé. La PR n'est ouverte qu'après le
push final, en revue, afin de respecter la règle « un seul push par ticket »
(le push d'un claim en draft ferait doubler les exécutions de CI).

## 4. Développement (TDD)

- Écrire le test **rouge** (unit / intégration / E2E) → implémenter → refactor
- **Un seul push** par ticket (amend autorisé avant push) – GG‑12
- Exception unique et tracée : un push correctif est admis si la CI échoue pour une cause externe au ticket ; il est justifié dans la PR et consigné dans `docs/PV_RECETTE.md`.
- Commits **Conventional Commits** en **français** : `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `ci:` – GG‑03

## 5. Fin de session / Prêt pour revue

```bash
# 1. Tests locaux complets
pnpm install --frozen-lockfile
pnpm lint && pnpm typecheck && pnpm test
# 2. Si backend touché
(cd apps/backend && pnpm db:generate && pnpm test:integration)
# 3. Marquer « Terminé », régénérer artefacts, puis commiter
python3 docs/tools/build_backlog.py && python3 docs/tools/velocity_tracker.py
git add docs/tools/tickets_data.py
git commit -m "feat: implement TAKT-L<lot>-<nn> …"
# 4. Push unique, puis PR prête pour revue (un seul push par ticket)
git push -u origin HEAD
gh pr create --base develop --title "feat(TAKT-L<lot>-<nn>): <titre>" --body "Implémentation terminée, vérifications locales vertes."
gh pr checks --watch
```

## 6. CI (`.github/workflows/ci.yml` – aligné sur SPEC_CI)

- Jobs : `lint-and-typecheck` → `test` (unit + int + coverage) → `build` → `docker-build` → `e2e` (Playwright).
- CI déclenchée **uniquement** à la PR prête pour revue vers `develop`, puis au push/merge dans `develop`.
- Aucun lancement sur push de branche de ticket, ouverture de PR ou mise à jour d'une PR draft.
- Le job requis par la protection de `develop` est `CI gate`.
- `concurrency` annule les runs supersédés ; `develop` est mis en file d'attente.
- Le déploiement recette est isolé dans `.github/workflows/deploy-recette.yml` et déclenché par push sur `main`.
- En attendant l'infrastructure cible, le déploiement utilise Docker Compose sur un runner GitHub-hosted ; la stack est éphémère et détruite à la fin du job. Il ne remplace pas la recette métier persistante.
- Images Docker taguées `sha-${GITHUB_SHA}` ; `latest` déplacé seulement après déploiement recette vert.

## 7. Sync avec `develop` (merge, pas de rebase forcé)

```bash
git fetch --prune
git merge origin/develop   # résoudre conflits manuellement, expliquer la résolution
```

## 8. Nettoyage post‑merge (local)

```bash
git fetch --prune
git for-each-ref --format='%(refname:short) %(upstream:track)' refs/heads |
awk '$2=="[gone]" {print $1}' | xargs -r git branch -d
```

## 9. Sécurité

- `git-secrets` + `pnpm audit` dans CI
- Aucun secret en clair (GG‑11) – variables via `.env.local` (dev) ou Docker secrets (recette/prod)
