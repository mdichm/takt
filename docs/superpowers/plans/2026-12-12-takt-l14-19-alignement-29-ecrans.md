# Plan d’implémentation — Alignement documentaire sur les 29 écrans

**Date** : 2026-12-12
**Ticket** : `TAKT-L14-19`
**Statut** : plan approuvé, exécuté et vérifié
**Périmètre** : documentation conceptuelle, backlog et contrôle de cohérence de l’inventaire `EC-*`

## 1. Objectif

Remplacer le décompte historique erroné de 26 écrans par le canon de 29 écrans, sans modifier le produit :

- 3 écrans transversaux ;
- 4 écrans administration ;
- 12 écrans gestion ;
- 5 écrans RDEP ;
- 5 écrans direction.

## 2. Décisions actées

1. `apps/frontend/src/app/routes.ts` est la source technique exécutable de l’inventaire.
2. Les 29 codes `EC-*` de `docs/UI_ARBORESCENCE.md` constituent le canon conceptuel.
3. `docs/UI_ARBORESCENCE.md`, `docs/UI_WIREFRAMES.md`, la table de routage de `docs/UI_FRONTEND_SPECS.md` et `routes.ts` doivent exposer exactement le même ensemble.
4. La décision D3/D4 de `TAKT-L00-03` est conservée comme trace historique mais explicitement supersédée par `TAKT-L14-19`.
5. Le job CI `Doc Check (backlog)` devient bloquant pour toute divergence d’inventaire ou de décomposition.

## 3. Tâches

### Tâche 1 — Corriger le canon conceptuel

- Corriger le total de `docs/UI_ARBORESCENCE.md`.
- Documenter la source canonique et la décomposition.
- Aligner les décomptes actifs de `SPEC_ACCESSIBILITE.md`, `GAPS_RESOLUTION_SUMMARY.md` et `.cline/rules/frontend.md`.

### Tâche 2 — Tracer la supersession D3/D4

- Conserver l’historique de `TAKT-L00-03` avec la mention `supersédé par TAKT-L14-19`.
- Corriger les descriptions actives du backlog.
- Ajouter `TAKT-L14-19` à `docs/tools/tickets_data.py` et `docs/BACKLOG_TAKT.md`.
- Recalculer les totaux depuis la source Python.

### Tâche 3 — Automatiser le contrôle

- Étendre `docs/tools/verifier_coherence.py` avec la comparaison des quatre ensembles `EC-*`.
- Vérifier le total 29 et les catégories 3 + 4 + 12 + 5 + 5.
- Refuser les mentions actives périmées de 26 écrans dans les documents de référence.
- Ajouter `docs/tools/test_verifier_coherence.py` et l’exécuter dans `doc-check`.

### Tâche 4 — Clôturer l’audit

- Marquer `ANO-003` comme corrigée dans `docs/RAPPORT_AUDIT_PLAYWRIGHT_2026-12-11.md`.
- Documenter la correction et le contrôle automatisé.

### Tâche 5 — Valider

- Exécuter les tests Python du contrôleur.
- Régénérer les artefacts backlog et vélocité.
- Exécuter le vérificateur de cohérence.
- Vérifier l’absence de mention active de 26 écrans.
- Contrôler le diff et s’assurer que `docs/design/` reste non suivi.

## 4. Critères de fin

- Les quatre sources exposent exactement les mêmes 29 codes `EC-*`.
- La décomposition canonique est 3 + 4 + 12 + 5 + 5.
- Aucun décompte actif ne présente 26 écrans comme le canon.
- `ANO-003` est clôture et la supersession D3/D4 est tracée.
- Les tests du contrôleur et `verifier_coherence.py` passent.
- Aucun changement applicatif ni aucune nouvelle dépendance.
