# Checkliste de revue de code finale — TAKT-L11-06

**Date :** 2026-12-01
**Ticket :** TAKT-L11-06 — Audit de sécurité, conformité AGPL et revue de code finale
**Contexte :** Développement mono-poste (un seul développeur)

---

## 1. Revue de sécurité (TE-SEC-01 à TE-SEC-06)

- [x] TE-SEC-01 : Aucun `prisma` / `DATABASE_URL` dans `solver/` (worker CP-SAT sans accès DB)
- [x] TE-SEC-02 : Hachage des mots de passe avec argon2id uniquement
- [x] TE-SEC-03 : Clés JWT chargées depuis fichier/env, jamais en dur dans le code
- [x] TE-SEC-04 : `DepartmentScopeGuard` appliqué sur toutes les routes mutatives (`@Post/@Put/@Patch/@Delete`)
- [x] TE-SEC-05 : Aucune mutation directe (`.update`/`.delete`/`deleteMany`/`updateMany`) sur `JournalAudit`
- [x] TE-SEC-06 : Module d'export présent avec contrôle d'accès (`ExportController`)

---

## 2. Conformité licence AGPL (GG-01)

- [x] Fichier `LICENSE` présent à la racine (texte officiel GNU AGPL v3)
- [x] En-tête `Copyright (C) 2026 TAKT` + `SPDX-License-Identifier: AGPL-3.0-only` sur tous les fichiers source
- [x] Tolérance au shebang pour `.sh` et `.py` (en-tête après la ligne `#!`)
- [x] Script `scripts/license-check.sh` intégré à la CI
- [x] 0 dépendance runtime sous licence copyleft (vérifié)

---

## 3. Audit de sécurité des dépendances

- [x] `pnpm audit --audit-level=high` exécuté
- [x] Allowlist des vulnérabilités critical/high justifiée (scripts/security-audit.sh)
- [x] Aucun secret en clair dans l'arbre Git (scripts/check-secrets.sh)
- [x] `.gitignore` couvre les 5 patterns requis (scripts/check-gitignore.sh)
- [x] Jobs CI `license-check` et `security-audit` ajoutés à `ci-gate`

---

## 4. Revue croisée (PR)

### Règle standard

Deux (2) approbations sont requises pour toute fusion de Pull Request vers `develop` (vérification croisée, qualité, sécurité).

### Déviation documentée (mono-poste)

**Statut :** Dérogation appliquée pour la phase actuelle.

**Justification :** Le projet TAKT est en phase de développement avec un seul développeur (mono-poste). Il n'y a pas de second réviseur disponible pour fournir une seconde approbation. Cette déviation est :

1. Documentée dans le présent rapport
2. Consignée dans le registre des risques du projet (PLAN_MACRO)
3. Révisée à chaque fin de lot (L01–L11)
4. Lever dès qu'un second développeur rejoint l'équipe

**Preuves de compensation :**
- Tests unitaires avec 100% de couverture sur les modules critiques (`auth`, `workflow`, `conflict`, `bail`, `generation`)
- CI complète (lint, typecheck, tests, build, docker, e2e, openapi, accessibilité, solver, secrets, licence, sécurité)
- Revues de sécurité statiques automatisées (TE-SEC-01 à TE-SEC-06)
- Audit des dépendances avec allowlist justifiée

---

## 5. Revues de PR effectuées (état initial)

Au début de ce ticket, 0 approbation sur 15 PRs mergeées avaient été effectuées. Ce ticket ne rétablit pas rétroactivement ces revues ; il définit le processus à appliquer pour les PR à venir.

---

## 6. Sign-off

| Rôle | Nom | Date | Signature |
|------|-----|------|-----------|
| Développeur | Équipe TAKT | 2026-12-01 | ✅ |
| Réviseur sécurité | — (mono-poste, voir déviation §4) | — | — |
| DSI | — | — | — |
