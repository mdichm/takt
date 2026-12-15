#!/usr/bin/env python3
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
"""Génère le manifeste contrôlé des preuves de clôture des tickets TAKT.

Les commits principaux sont recherchés dans les messages Git qui citent le
ticket. À défaut, le commit qui a introduit l'identifiant dans
``tickets_data.py`` est conservé comme preuve d'état, explicitement qualifiée
dans le rapport. Aucun SHA n'est inventé et chaque SHA est vérifié par Git.

Le manifeste dépend de l'historique Git courant : un squash-merge réécrit cet
historique et change les SHA cités. Il est donc écrit dans ``dist/``, dossier
ignoré par Git, et **jamais versionné** : le conserver dans ``docs/`` rendait
la CI rouge après chaque fusion. Les rapports de clôture restent versionnés
dans ``docs/closures/`` et ne sont créés qu'une fois.
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from tickets_data import TICKETS

RACINE = Path(__file__).resolve().parents[2]
DIST = RACINE / "dist"
MANIFESTE = DIST / "ticket_evidence.json"
DOSSIER_RAPPORTS = RACINE / "docs/closures"
SOURCE_STATUTS = "docs/tools/tickets_data.py"


def _git(racine: Path, *arguments: str) -> str:
    resultat = subprocess.run(
        ["git", *arguments],
        cwd=racine,
        check=True,
        capture_output=True,
        text=True,
    )
    return resultat.stdout.strip()


def _commits_existants(racine: Path, candidats: list[str]) -> list[str]:
    uniques: list[str] = []
    for candidat in candidats:
        if not candidat or candidat in uniques:
            continue
        try:
            _git(racine, "cat-file", "-e", f"{candidat}^{{commit}}")
        except subprocess.CalledProcessError:
            continue
        uniques.append(candidat)
    return uniques


def _commits_mentionnant(racine: Path, ticket_id: str) -> list[str]:
    sortie = _git(racine, "log", "HEAD", "--format=%H%x09%s", f"--grep={ticket_id}")
    return _commits_existants(
        racine, [ligne.split("\t", 1)[0] for ligne in sortie.splitlines()]
    )


def _commit_introduction(racine: Path, ticket_id: str) -> str | None:
    sortie = _git(
        racine,
        "log",
        "HEAD",
        "--reverse",
        "--format=%H",
        f"-S{ticket_id}",
        "--",
        SOURCE_STATUTS,
    )
    candidats = [ligne for ligne in sortie.splitlines() if ligne]
    return candidats[0] if candidats else None


def _rapport_existant(racine: Path, ticket_id: str) -> Path | None:
    candidat = racine / f"docs/CLOTURE_{ticket_id}.md"
    return candidat if candidat.is_file() else None


def generer_ticket(ticket: object, racine: Path = RACINE) -> dict[str, object]:
    commits: list[str] = []
    niveau = "sans preuve de clôture"
    if ticket.status == "Terminé":
        commits = _commits_mentionnant(racine, ticket.id)
        niveau = "mention explicite du ticket"
        if not commits:
            introduction = _commit_introduction(racine, ticket.id)
            commits = _commits_existants(
                racine, [introduction] if introduction else []
            )
            niveau = "état du backlog"

    rapport_existant = _rapport_existant(racine, ticket.id)
    rapport_standard = racine / "docs/closures" / f"{ticket.id}.md"
    if ticket.status != "Terminé":
        chemin_rapport = None
    elif rapport_existant:
        chemin_rapport = rapport_existant.relative_to(racine).as_posix()
    else:
        chemin_rapport = rapport_standard.relative_to(racine).as_posix()

    return {
        "id": ticket.id,
        "status": ticket.status,
        "commits": commits,
        "commit_evidence_level": niveau,
        "closure_report": chemin_rapport,
    }


def _ecrire_rapport(
    ticket: object, entree: dict[str, object], racine: Path = RACINE
) -> None:
    chemin = racine / "docs/closures" / f"{ticket.id}.md"
    if chemin.exists():
        return
    commits = entree["commits"]
    niveau = entree["commit_evidence_level"]
    if commits:
        references = "\n".join(f"- `{sha}` — preuve de niveau **{niveau}**." for sha in commits)
    else:
        references = "- Aucun commit local vérifiable ne cite directement ce ticket."
    chemin.write_text(
        f"""<!-- Copyright (C) 2026 TAKT -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Rapport de clôture — {ticket.id}

- **Ticket** : {ticket.id} — {ticket.titre}
- **Statut** : {ticket.status}
- **SP** : {ticket.sp}
- **Exigences** : {', '.join(ticket.exigences)}

## Références de preuve

{references}

## Qualification

Ce rapport est généré par `docs/tools/build_ticket_evidence.py`. Un commit de
niveau **mention explicite du ticket** prouve que le ticket est cité dans
l'historique, sans prétendre que ce commit implémente à lui seul toutes les
exigences. Un commit de niveau **état du backlog** prouve seulement
l'enregistrement du statut. Les preuves fonctionnelles sont conservées dans
les rapports spécifiques et les artefacts CI associés.

## Vérification

Le présent fichier est contrôlé par `verifier_preuves_tickets()` à partir de
`dist/ticket_evidence.json` et de `docs/tools/tickets_data.py`.
""",
        encoding="utf-8",
    )


def generer_manifeste(
    tickets: list[object] | None = None, racine: Path = RACINE
) -> Path:
    """Écrit le manifeste des preuves dans ``dist/`` et retourne son chemin."""
    liste = TICKETS if tickets is None else tickets
    entrees = [generer_ticket(ticket, racine) for ticket in liste]
    chemin = racine / "dist" / MANIFESTE.name
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(
        json.dumps({"tickets": entrees}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return chemin


def main() -> None:
    (RACINE / "docs/closures").mkdir(parents=True, exist_ok=True)
    for ticket in TICKETS:
        entree = generer_ticket(ticket)
        if ticket.status == "Terminé" and not entree["closure_report"]:
            raise RuntimeError(f"Rapport de clôture manquant pour {ticket.id}")
        if ticket.status == "Terminé" and not entree["commits"]:
            raise RuntimeError(f"Commit de preuve absent pour {ticket.id}")
        if ticket.status == "Terminé" and not _rapport_existant(RACINE, ticket.id):
            _ecrire_rapport(ticket, entree)
    chemin = generer_manifeste()
    print(f"✓ {chemin.relative_to(RACINE)} : {len(TICKETS)} entrées")


if __name__ == "__main__":
    main()
