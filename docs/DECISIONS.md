<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Registre canonique des décisions TAKT

Ce registre est la source de vérité des décisions. Il est généré par
`docs/tools/build_decisions.py` à partir des Decision Logs indexés dans
`docs/SF_TAKT.md` et `docs/ST_TAKT.md` et les documents conceptuels associés.

| ID | Date | Statut | Décision | Conséquence technique | Documents impactés | Ticket backlog |
| --- | --- | --- | --- | --- | --- | --- |
| DL-01 | Oct 2026 | Figé | Solver CP-SAT (pas FET) | Le solver reçoit des fichiers dérivés, pas d'accès direct à la base métier | SF_TAKT.md | TAKT-L00-05 |
| DL-02 | Oct 2026 | Figé | 10 états de workflow | initial, rep_pedag, brouillon, generation, edition, valid_pedag, valid_dir, valide, publie, archive | SF_TAKT.md | TAKT-L00-05 |
| DL-03 | Oct 2026 | Figé | Raccourcis rôles | admin, gest, rdep, dir | SF_TAKT.md | TAKT-L00-05 |
| DL-04 | Oct 2026 | Figé | Pas de portail public | Consultation interne uniquement, diffusion par exports | SF_TAKT.md | TAKT-L00-05 |
| DL-05 | Oct 2026 | Figé | Immutabilité publiée | publie → seule transition possible : archive | SF_TAKT.md | TAKT-L00-05 |
| DL-06 | Oct 2026 | Figé | Pas de calendrier académique | Grille hebdomadaire dupliquée, sans jours fériés ni vacances | SF_TAKT.md | TAKT-L00-05 |
| DL-07 | Oct 2026 | Figé | Charge figée | Verrouillée une fois l'affectation pédagogique validée (rep_pedag → brouillon) | SF_TAKT.md | TAKT-L00-05 |
| DL-08 | Oct 2026 | Figé | Génération conditionnée | Tous les départements doivent avoir validé avant lancement | SF_TAKT.md | TAKT-L00-05 |
| DL-09 | Oct 2026 | Figé | Source de vérité Prisma | packages/db/prisma/schema.prisma est le schéma exécutable unique ; l'ancien contrat contract.prisma (E0.5) est archivé sous docs/archives/contract.prisma et n'est plus maintenu. | SF_TAKT.md | TAKT-L00-05 |
| DL-DT-01 | Oct 2026 | Figé | Deux thèmes : Normal et Ramadan | Switch de thème via variable CSS, pas de rechargement | UI_DESIGN_TOKENS.md | TAKT-L00-05 |
| DL-DT-02 | Oct 2026 | Figé | Tokens au format CSS custom properties | packages/design-tokens/ avec fichiers .css ou .js exportant les tokens | UI_DESIGN_TOKENS.md | TAKT-L00-05 |
| DL-DT-03 | Oct 2026 | Figé | WCAG AA sur les deux thèmes | Contrastes vérifiés pour Normal et Ramadan | UI_DESIGN_TOKENS.md | TAKT-L00-05 |
| DL-DT-04 | Oct 2026 | Figé | Pas de mode sombre en v1.0 | Seuls Normal et Ramadan sont prévus | UI_DESIGN_TOKENS.md | TAKT-L00-05 |
| DL-FS-01 | Oct 2026 | Figé | React 18 + TypeScript + Vite | Stack moderne, typage statique, build rapide | UI_FRONTEND_SPECS.md | TAKT-L00-05 |
| DL-FS-02 | Oct 2026 | Figé | Zustand pour l'état global | Store léger, pas de boilerplate Redux | UI_FRONTEND_SPECS.md | TAKT-L00-05 |
| DL-FS-03 | Oct 2026 | Figé | TanStack Query pour les requêtes serveur | Cache, synchronisation, retry intégrés | UI_FRONTEND_SPECS.md | TAKT-L00-05 |
| DL-FS-04 | Oct 2026 | Figé | @dnd-kit pour la grille EDT | Dépendance DL-WF-01, gestion avancée des collisions | UI_FRONTEND_SPECS.md | TAKT-L00-05 |
| DL-FS-05 | Oct 2026 | Figé | React Hook Form + Zod pour les formulaires | Validation partagée frontend/backend, UX cohérente | UI_FRONTEND_SPECS.md | TAKT-L00-05 |
| DL-FS-06 | Oct 2026 | Figé | React Router pour le routage | Routage déclaratif, guards d'accès par rôle | UI_FRONTEND_SPECS.md | TAKT-L00-05 |
| DL-FS-07 | Oct 2026 | Figé | CSS custom properties pour les design tokens | Switch de thème instantané, pas de rechargement | UI_FRONTEND_SPECS.md | TAKT-L00-05 |
| DL-FS-08 | Oct 2026 | Figé | Vitest + Testing Library + Playwright | Pyramide de tests complète, couverture des parcours critiques | UI_FRONTEND_SPECS.md | TAKT-L00-05 |
| DL-IX-01 | Oct 2026 | Figé | Drag&drop avec @dnd-kit | Dépendance frontend, gestion des états de drop (valid/invalid) | UI_INTERACTIONS.md | TAKT-L00-05 |
| DL-IX-02 | Oct 2026 | Figé | Contrôle optimiste en seconde ligne | Vérification de version avant écriture, message de conflit si modification concurrente | UI_INTERACTIONS.md | TAKT-L00-05 |
| DL-IX-03 | Oct 2026 | Figé | Bail d'édition 30 min | Compte à rebours affiché, bouton renouveler, forçage par admin | UI_INTERACTIONS.md | TAKT-L00-05 |
| DL-IX-04 | Oct 2026 | Figé | Pas d'écran enseignant | Pas d'interaction enseignant ; diffusion .ics/PDF par email | UI_INTERACTIONS.md | TAKT-L00-05 |
| DL-TE-01 | Oct 2026 | Figé | Stack frontend : React 18 + TypeScript + Vite | E0.3f | ST_TAKT.md | TAKT-L00-05 |
| DL-TE-02 | Oct 2026 | Figé | Stack backend : NestJS + PostgreSQL + Prisma | Compatibilité avec l'équipe | ST_TAKT.md | TAKT-L00-05 |
| DL-TE-03 | Oct 2026 | Figé | Solver : CP-SAT (pas FET) | EX-PRI-01 | ST_TAKT.md | TAKT-L00-05 |
| DL-TE-04 | Oct 2026 | Figé | Pas de portail public, diffusion par exports uniquement | EX-PRI-04 | ST_TAKT.md | TAKT-L00-05 |
| DL-TE-05 | Oct 2026 | Figé | Version publiée = immuable, seule transition vers archive | EX-PRI-02 | ST_TAKT.md | TAKT-L00-05 |
| DL-TE-06 | Oct 2026 | Figé | Bail d'édition : 30 min, renouvelable, forçage admin | DL-04 | ST_TAKT.md | TAKT-L00-05 |
| DL-TE-07 | Oct 2026 | Figé | Auth : argon2id + JWT (15 min + refresh 7 j rotatif) | Sécurité | ST_TAKT.md | TAKT-L00-05 |
| DL-TE-08 | Oct 2026 | Figé | Journal d'audit immuable, rétention 3 ans | Conformité | ST_TAKT.md | TAKT-L00-05 |
| DL-TE-09 | Oct 2026 | Figé | Matrice workflow de 18 transitions après arbitrage des rejets | EX-WKF-02, EX-WKF-03, EX-WKF-07 | ST_TAKT.md | TAKT-L00-05 |
| DL-TE-10 | Oct 2026 | Figé | Le rejet départemental cible edition, jamais brouillon | DL-WF-05, DL-WF-06 | ST_TAKT.md | TAKT-L00-05 |
| DL-UI-01 | Oct 2026 | Figé | Grille EDT en drag&drop avec dnd-kit | Dépendance frontend à @dnd-kit pour la grille interactive | UI_ARBORESCENCE.md | TAKT-L00-05 |
| DL-UI-02 | Oct 2026 | Figé | Pas de compte enseignant | Diffusion par e-mail uniquement (.ics, PDF), pas d'interface enseignant | UI_ARBORESCENCE.md | TAKT-L00-05 |
| DL-UI-03 | Oct 2026 | Figé | Thème Ramadan vs Normal | Deux variantes de thème gérées par les design tokens (E0.3e : packages/design-tokens/) | UI_ARBORESCENCE.md | TAKT-L00-05 |
| DL-UI-04 | Oct 2026 | Figé | WCAG AA | Contraste conforme, états jamais rendus par la seule couleur (libellé + icône), pas de mode sombre en v1.0 | UI_ARBORESCENCE.md | TAKT-L00-05 |
| DL-UX-01 | Oct 2026 | Figé | Pas d'écran enseignant | Diffusion par e-mail uniquement (.ics, PDF), pas d'interface enseignant | UI_USER_FLOWS.md | TAKT-L00-05 |
| DL-UX-02 | Oct 2026 | Figé | Grille EDT drag&drop avec dnd-kit | Dépendance frontend @dnd-kit pour la grille interactive | UI_USER_FLOWS.md | TAKT-L00-05 |
| DL-UX-03 | Oct 2026 | Figé | Bail d'édition 30 min | Verrou exclusif par version, admin peut forcer la libération | UI_USER_FLOWS.md | TAKT-L00-05 |
| DL-UX-04 | Oct 2026 | Figé | WCAG AA | Contraste conforme, états jamais rendus par la seule couleur (libellé + icône) | UI_USER_FLOWS.md | TAKT-L00-05 |
| DL-WF-01 | Oct 2026 | Figé | Grille EDT drag&drop avec @dnd-kit | Dépendance frontend à @dnd-kit pour la grille interactive sur EC-GES-06 | UI_WIREFRAMES.md | TAKT-L00-05 |
| DL-WF-02 | Oct 2026 | Figé | Pas d'écran enseignant | Pas de maquette enseignant ; diffusion par e-mail uniquement (.ics, PDF) | UI_WIREFRAMES.md | TAKT-L00-05 |
| DL-WF-03 | Oct 2026 | Figé | Thème Ramadan vs Normal | Deux variantes de thème gérées par les design tokens (E0.3e : packages/design-tokens/) | UI_WIREFRAMES.md | TAKT-L00-05 |
| DL-WF-04 | Oct 2026 | Figé | WCAG AA | Contraste conforme, états jamais rendus par la seule couleur (libellé + icône), pas de mode sombre en v1.0 | UI_WIREFRAMES.md | TAKT-L00-05 |
| DL-WF-05 | Oct 2026 | Figé | Rejet départemental vers edition | Un rejet depuis valid_pedag ne cible jamais brouillon. | WORKFLOW_METIER.md | TAKT-L00-05 |
| DL-WF-06 | Oct 2026 | Figé | Rejet Direction typé selon le motif | Motif pédagogique → rep_pedag ; motif planning → edition. | WORKFLOW_METIER.md | TAKT-L00-05 |

## Règle de maintenance

Toute nouvelle décision doit d'abord être ajoutée à son Decision Log source,
puis le registre canonique doit être régénéré. Une décision absente des
sources ne doit pas être ajoutée directement dans ce fichier.
