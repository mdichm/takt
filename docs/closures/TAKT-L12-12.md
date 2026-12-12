<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L12-12

- **Ticket** : TAKT-L12-12 — Corriger le déploiement de la recette éphémère (docker-compose.recette.yml désynchronisé avec le workflow)
- **Statut** : Terminé
- **SP** : 3
- **Exigences** : .github/workflows/deploy-recette.yml, docker-compose.recette.yml, scripts/check-deploy-recette.sh

## Références de preuve

- `aeacc06ed8585b43672b7bf40f82c883f2cae138` — preuve de niveau **mention explicite du ticket**.
- `5ebcd7fb328456b7a5c724f1d75de3af4f60c50b` — preuve de niveau **mention explicite du ticket**.

## Qualification

Ce rapport est généré par `docs/tools/build_ticket_evidence.py`. Un commit de
niveau **mention explicite du ticket** prouve que le ticket est cité dans
l'historique, sans prétendre que ce commit implémente à lui seul toutes les
exigences. Un commit de niveau **état du backlog** prouve seulement
l'enregistrement du statut. Les preuves fonctionnelles sont conservées dans
les rapports spécifiques et les artefacts CI associés.

## Vérification

Le présent fichier est contrôlé par `verifier_preuves_tickets()` à partir de
`docs/ticket_evidence.json` et de `docs/tools/tickets_data.py`.
