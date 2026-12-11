<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — TAKT-L14-15

- **Ticket** : TAKT-L14-15 — Corriger l'échec intermittent du contrat de déploiement de recette (SIGPIPE sur docker compose config --services)
- **Statut** : Terminé
- **SP** : 1
- **Exigences** : scripts/check-deploy-recette.sh, GG-14

## Références de preuve

- `e9280e69bc073c3ebfcc654dcaba324334c2c333` — preuve de niveau **mention explicite du ticket**.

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
