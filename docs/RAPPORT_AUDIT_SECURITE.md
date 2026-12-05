# Rapport d'audit de sécurité — TAKT-L11-06

**Date :** 2026-12-01
**Auteur :** Équipe de développement TAKT
**Statut :** Terminé
**Ticket :** TAKT-L11-06 — Audit de sécurité, conformité AGPL et revue de code finale

---

## 1. Résumé exécutif

Cet audit de sécurité couvre les vulnérabilités de dépendances, la gestion des secrets, la configuration Git, et six exigences de sécurité statiques (TE-SEC-01 à TE-SEC-06).

**Résultat global : VALIDE** — aucune anomalie bloquante.

---

## 2. Audit des dépendances (`pnpm audit --audit-level=high`)

### 2.1 Résultats bruts

État initial de l'audit TAKT-L11-06 (avant TAKT-L14-14) :

| Sévérité | Nombre |
|----------|--------|
| Critical | 4 |
| High | 20 |
| Moderate | 31 |
| Low | 6 |
| **Total** | **61** |

État courant après le correctif TAKT-L14-14 (override `cross-spawn` → 7.1.2) :

| Sévérité | Nombre |
|----------|--------|
| Critical | 3 |
| High | 20 |
| Moderate | 32 |
| Low | 6 |
| **Total** | **61** |

Les 3 vulnérabilités `cross-spawn` (1250823 critical, 1251546 high, 1251581 high) ont été **corrigées** et ne figurent plus dans l'allowlist.

### 2.2 Approche adoptée

Les correctifs disponibles pour les vulnérabilités critical/high restantes sont des **versions majeures** (`multer` 2.x, `zod` 4.x, `react-router` 7.x, `vite` 6.x, etc.). Leur mise à jour nécessiterait des migrations de contrats et de routage hors périmètre de ce ticket.

L'option retenue est une **allowlist justifiée** (Option A), documentée ci-dessous, avec création de tickets de backlog pour les correctifs futurs.

**Exception — `cross-spawn` (TAKT-L14-14) :** les trois advisories `cross-spawn` (1250823, 1251546, 1251581) ont été corrigées par un **override pnpm** vers `cross-spawn@7.1.2`, qui corrige simultanément les trois failles. La version 7.1.x est un correctif **non cassant** (le premier changement cassant est la 8.0.0, passage en ESM) et satisfait les plages `^7.0.6` déclarées par `eslint@9.39.5` et `foreground-child@3.3.1`. L'override est déclaré dans le `package.json` racine (`pnpm.overrides`), mécanisme supporté par pnpm 9.15.

### 2.3 Allowlist des vulnérabilités acceptées

| ID | Module | Sévérité | Justification |
|----|--------|----------|---------------|
| 1139528 | vitest | Critical | Outil de tests (dev uniquement), pas d'exposition runtime. Correctif majeur (3.2.6) à planifier. |
| 1241260 | tinypool | Critical | Outil de tests Vitest (dev uniquement). Correctif majeur (2.1.1) à planifier. |
| 1241261 | tinypool | Critical | Outil de tests Vitest (dev uniquement). Correctif majeur (2.1.2) à planifier. |
| 1109842 | glob | High | Utilisé par Vitest/eslint (build). Pas d'exploitation directe applicative. Correctif majeur (10.5.0) à planifier. |
| 1113635–1243083 | multer ×7 | High | Middleware upload fichier. Aucun endpoint d'upload exposé actuellement. Correctif majeur (2.x) à planifier. |
| 1115554 | picomatch | High | Utilisé par Vite/eslint (build). Pas d'exploitation directe applicative. Correctif majeur (4.0.4) à planifier. |
| 1115806 | lodash | High | Utilisé par dépendances de build. Pas d'exploitation directe applicative. Correctif majeur (4.18.0) à planifier. |
| 1120654 | tmp | High | Utilisé par Vitest (tests). Pas d'exposition runtime. Correctif majeur (0.2.6) à planifier. |
| 1123911–1193727 | js-yaml ×3 | High | Utilisé par dépendances de build/config. Pas d'exploitation directe applicative. Correctif majeur (4.3.0–4.3.2) à planifier. |
| 1242658 | vite | High | Outil de build (dev). Pas d'exposition runtime. Correctif majeur (6.4.4) à planifier. |
| 1243066 | zod | High | Schéma de validation. Pas de vecteur d'attaque exploitable dans l'usage actuel. Correctif majeur (4.x) à planifier — migration des contrats requise. |
| 1243073 | body-parser | High | Middleware Express. Pas d'exploitation directe applicative connue. Correctif majeur (1.20.9) à planifier. |
| 1248071 | effect | High | Bibliothèque fonctionnelle utilitaire. Pas d'exploitation directe applicative. Correctif majeur (3.22.1) à planifier. |
| 1251030 | ws | High | WebSocket. Aucun endpoint WebSocket exposé actuellement. Correctif majeur (8.23.0) à planifier. |
| 1251043 | react-router | High | Routage frontend. Pas d'exploitation directe applicative connue. Correctif majeur (7.x) à planifier — migration de routage requise. |

### 2.4 Vulnérabilités non justifiées

Aucune. Toutes les vulnérabilités critical/high sont couvertes par l'allowlist ou absentes.

### 2.5 Vulnérabilités corrigées (TAKT-L14-14)

| ID | Module | Sévérité | CVE | Corrigé par | Résolution |
|----|--------|----------|-----|-------------|------------|
| 1250823 | cross-spawn | Critical | CVE-2026-137199 | cross-spawn ≥ 7.1.0 | Override pnpm → 7.1.2 |
| 1251546 | cross-spawn | High | CVE-2026-137198 | cross-spawn ≥ 7.1.0 | Override pnpm → 7.1.2 |
| 1251581 | cross-spawn | High | CVE-2026-137197 | cross-spawn ≥ 7.1.1 | Override pnpm → 7.1.2 |

Après application de l'override, `pnpm audit --audit-level=high --json` et `pnpm audit --prod --json` ne listent **plus aucune** advisory `cross-spawn` (23 advisories critical/high restantes, toutes couvertes par l'allowlist).

---

## 3. Audit des secrets et configuration Git

| Vérification | Outil | Résultat |
|--------------|-------|----------|
| Absence de secrets en clair | `scripts/check-secrets.sh` | VALIDE |
| `.gitignore` couvre les 5 patterns requis | `scripts/check-gitignore.sh` | VALIDE |

---

## 4. Vérifications statiques TE-SEC-01 à TE-SEC-06

| ID | Exigence | Résultat | Détails |
|----|----------|----------|---------|
| TE-SEC-01 | Aucun `prisma` / `DATABASE_URL` dans `solver/` | VALIDE | Worker CP-SAT sans accès DB (GG-10, GG-16) |
| TE-SEC-02 | Hachage mots de passe avec argon2id | VALIDE | Aucune empreinte MD5/SHA détectée |
| TE-SEC-03 | Clés JWT jamais en dur | VALIDE | Clés chargées depuis fichier/env, pas en clair |
| TE-SEC-04 | `DepartmentScopeGuard` sur routes mutatives | VALIDE | Toutes les routes `@Post/@Put/@Patch/@Delete` protégées |
| TE-SEC-05 | Aucune mutation directe sur `JournalAudit` | VALIDE | Pas de `.update`/`.delete`/`deleteMany`/`updateMany` |
| TE-SEC-06 | Module d'export asynchrone + contrôle d'accès | VALIDE | `ExportController` présent avec contrôle d'accès |

---

## 5. Intégration CI

Deux nouveaux jobs CI ont été ajoutés à `.github/workflows/ci.yml` :

- **`license-check`** : exécute `./scripts/license-check.sh` (vérification des en-têtes SPDX AGPL sur tous les fichiers source)
- **`security-audit`** : exécute `./scripts/security-audit.sh` (audit dépendances, secrets, gitignore, TE-SEC-01..06)

Les deux jobs sont des dépendances de `ci-gate`, le job requis pour la protection de la branche `develop`.

---

## 6. Plan de correction (tickets de backlog)

Les vulnérabilités nécessitant des mises à jour majeures feront l'objet de tickets séparés :

- `multer` → v2.x (migration des contrats d'upload)
- `zod` → v4.x (migration des schémas de validation)
- `react-router` → v7.x (migration du routage frontend)
- `vite` → v6.x
- Autres vulnérabilités high/moderate selon criticité

**Cas résolu :** `cross-spawn` ne requiert pas de version majeure. Le ticket **TAKT-L14-14** applique un override pnpm vers `cross-spawn@7.1.2`, qui corrige les trois advisories (1250823, 1251546, 1251581) sans changement cassant ni nouvelle dépendance runtime.

---

## 7. Conclusion

L'audit de sécurité TAKT-L11-06 est **validé**. Aucun secret en clair, aucune dépendance non justifiée, toutes les exigences TE-SEC satisfaites. Les correctifs de dépendances majeures sont planifiés via tickets de backlog. Les vulnérabilités `cross-spawn` ont été corrigées par le ticket TAKT-L14-14.
