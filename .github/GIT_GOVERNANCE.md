# Gouvernance Git — Projet TAKT

Ce document décrit la gouvernance Git appliquée au projet TAKT. Il satisfait les exigences `PLAN_MACRO §6`, `GG-12` et `TAKT-L00-04`.

## Branches

- `main` est la branche de production. Elle est protégée : aucun push direct ni merge direct n'est autorisé.
- `develop` est la branche d'intégration. Toute pull request est ouverte vers `develop`.
- Une branche de ticket suit la convention stricte `feat/TAKT-Lxx-nn-<slug-kebab-case>`.
- La branche de ticket est créée depuis `origin/develop` au début du ticket et supprimée après fusion.

Exemple :

```bash
git fetch --prune
git switch -c feat/TAKT-L01-01-initialiser-depot-git origin/develop
```

## Cycle de vie d'un ticket

1. Marquer le ticket `En cours` dans `docs/tools/tickets_data.py` et régénérer les artefacts **localement** : le claim n'est pas poussé.
2. Créer la branche de ticket depuis `origin/develop`.
3. Développer, tester et commiter localement : l'amend de commit reste autorisé tant que la branche n'a pas été poussée.
4. Effectuer **un seul push** de la branche, contenant l'intégralité des commits du ticket.
5. Ouvrir la pull request vers `develop` **prête pour revue**. La PR n'est pas ouverte en draft : un push de claim ferait doubler le nombre de pushes et déclencherait deux exécutions de CI.
6. Après validation locale et CI verte, fusionner par squash-merge (historique linéaire, pas de merge commits — le dépôt les refuse).
7. Supprimer la branche de ticket locale et distante après fusion (`gh pr merge --squash --delete-branch`).

Le dépôt active `delete_branch_on_merge` : les branches de ticket fusionnées sont
supprimées automatiquement côté GitHub. Une branche de ticket encore présente
après sa fusion signale une fusion manuelle ou un oubli : elle doit être
supprimée explicitement (`git push origin --delete <branche>`) puis relayée par
`git fetch --prune`.

## Squash-merge et artefacts dépendants de l'historique

Le squash-merge réécrit l'historique : les SHA des commits fusionnés changent.
Tout artefact qui fige ces SHA **ne doit pas être versionné**, sinon la CI
compare un fichier généré à un état antérieur et échoue après chaque fusion.

C'est le cas du manifeste des preuves de clôture : il est généré dans
`dist/ticket_evidence.json`, dossier ignoré par Git, et publié comme artefact
CI. Seuls les fichiers canoniques réellement reproductibles restent versionnés :

- `docs/DECISIONS.md` (registre des décisions) ;
- `docs/closures/*.md` (rapports de clôture) ;
- `docs/CLOTURE_TAKT-*.md` (rapports de clôture spécifiques).

La CI vérifie que ces fichiers versionnés sont reproductibles **et** qu'aucun
nouveau fichier généré n'a été laissé non suivi (`git status --porcelain`).

## Commits

Les messages respectent Conventional Commits et sont rédigés en français :

```text
feat: ajouter la gestion des rôles
fix: corriger la validation du refresh token
docs: documenter la procédure de déploiement
refactor: simplifier le client Prisma
test: couvrir la rotation du jeton
ci: isoler le job de documentation
```

## Protection de `main`

La protection de `main` est configurée dans les règles du dépôt GitHub avec les exigences suivantes :

- pull request obligatoire avant fusion ;
- aucune fusion lorsque `CI gate` échoue ;
- aucune suppression ni réécriture de l'historique ;
- approbation requise selon la politique du dépôt ;
- Linear history activée via squash-merge (pas de merge commits).

La configuration distante est vérifiée avec l'API GitHub ou l'interface d'administration du dépôt. Une règle locale documentée ne peut pas, à elle seule, garantir la protection distante.

## Sécurité

- Les secrets ne sont jamais committés. `.env` et `.env.*` sont ignorés, à l'exception de `.env.example`.
- Les artefacts de dépendances, de build, de test et de couverture sont ignorés.
- `git diff --cached` et `git status` sont contrôlés avant chaque commit.
- Un seul push est autorisé par ticket.
- Exception unique et tracée : un push correctif supplémentaire est admis lorsque la CI échoue pour une cause **externe au ticket** (nouvel avis de sécurité, incident d'infrastructure). Ce push doit être justifié dans la pull request et consigné dans `docs/PV_RECETTE.md`. Aucun push supplémentaire n'est admis pour corriger le code du ticket : la correction relève alors d'un ticket dédié.

## Vérification du dépôt

Le script suivant vérifie les cinq cas d'ignorance exigés par la Definition of Done de `TAKT-L01-01` :

```bash
bash scripts/check-gitignore.sh
```
