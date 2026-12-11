#!/usr/bin/env python3
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
"""Génère le manifeste contrôlé des preuves de clôture des tickets TAKT.

Les commits principaux sont recherchés dans les messages Git qui citent le
ticket. À défaut, le commit qui a introduit l'identifiant dans
``tickets_data.py`` est conservé comme preuve d'état, explicitement qualifiée
dans le rapport. Aucun SHA n'est inventé et chaque SHA est vérifié par Git.
"""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from tickets_data import TICKETS

RACINE = Path(__file__).resolve().parents[2]
MANIFESTE = RACINE / "docs/ticket_evidence.json"
DOSSIER_RAPPORTS = RACINE / "docs/closures"
SOURCE_STATUTS = "docs/tools/tickets_data.py"


def _git(*arguments: str) -> str:
    resultat = subprocess.run(
        ["git", *arguments],
        cwd=RACINE,
        check=True,
        capture_output=True,
        text=True,
    )
    return resultat.stdout.strip()


def _commits_existants(candidats: list[str]) -> list[str]:
    uniques: list[str] = []
    for candidat in candidats:
        if not candidat or candidat in uniques:
            continue
        try:
            _git("cat-file", "-e", f"{candidat}^{{commit}}")
        except subprocess.CalledProcessError:
            continue
        uniques.append(candidat)
    return uniques


def _commits_mentionnant(ticket_id: str) -> list[str]:
    sortie = _git("log", "HEAD", "--format=%H%x09%s", f"--grep={ticket_id}")
    return _commits_existants([ligne.split("\t", 1)[0] for ligne in sortie.splitlines()])


def _commit_introduction(ticket_id: str) -> str | None:
    sortie = _git(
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


def _rapport_existant(ticket_id: str) -> Path | None:
    candidat = RACINE / f"docs/CLOTURE_{ticket_id}.md"
    return candidat if candidat.is_file() else None


def generer_ticket(ticket: object) -> dict[str, object]:
    commits: list[str] = []
    niveau = "sans preuve de clôture"
    if ticket.status == "Terminé":
        commits = _commits_mentionnant(ticket.id)
        niveau = "mention explicite du ticket"
        if not commits:
            introduction = _commit_introduction(ticket.id)
            commits = _commits_existants([introduction] if introduction else [])
            niveau = "état du backlog"

    rapport_existant = _rapport_existant(ticket.id)
    rapport_standard = DOSSIER_RAPPORTS / f"{ticket.id}.md"
    if ticket.status != "Terminé":
        chemin_rapport = None
    elif rapport_existant:
        chemin_rapport = rapport_existant.relative_to(RACINE).as_posix()
    else:
        chemin_rapport = rapport_standard.relative_to(RACINE).as_posix()

    return {
        "id": ticket.id,
        "status": ticket.status,
        "commits": commits,
        "commit_evidence_level": niveau,
        "closure_report": chemin_rapport,
    }


def _ecrire_rapport(ticket: object, entree: dict[str, object]) -> None:
    chemin = DOSSIER_RAPPORTS / f"{ticket.id}.md"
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
`docs/ticket_evidence.json` et de `docs/tools/tickets_data.py`.
""",
        encoding="utf-8",
    )


def main() -> None:
    DOSSIER_RAPPORTS.mkdir(parents=True, exist_ok=True)
    entrees = []
    for ticket in TICKETS:
        entree = generer_ticket(ticket)
        if ticket.status == "Terminé" and not entree["closure_report"]:
            raise RuntimeError(f"Rapport de clôture manquant pour {ticket.id}")
        if ticket.status == "Terminé" and not entree["commits"]:
            raise RuntimeError(f"Commit de preuve absent pour {ticket.id}")
        if ticket.status == "Terminé" and not _rapport_existant(ticket.id):
            _ecrire_rapport(ticket, entree)
        entrees.append(entree)
    MANIFESTE.write_text(
        json.dumps({"tickets": entrees}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"✓ {MANIFESTE.relative_to(RACINE)} : {len(entrees)} entrées")


if __name__ == "__main__":
    main()
