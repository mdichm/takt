#!/usr/bin/env python3
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
"""Génère le registre canonique des décisions à partir des Decision Logs sources."""
from __future__ import annotations

import re
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
REGISTRE = RACINE / "docs/DECISIONS.md"
SOURCES = [
    RACINE / "docs/SF_TAKT.md",
    RACINE / "docs/ST_TAKT.md",
    RACINE / "docs/WORKFLOW_METIER.md",
    RACINE / "docs/UI_DESIGN_TOKENS.md",
    RACINE / "docs/UI_FRONTEND_SPECS.md",
    RACINE / "docs/UI_INTERACTIONS.md",
    RACINE / "docs/UI_USER_FLOWS.md",
    RACINE / "docs/UI_WIREFRAMES.md",
    RACINE / "docs/UI_ARBORESCENCE.md",
]
MOTIF = re.compile(r"^\|\s*(DL-[A-Z0-9*-]+)\s*\|(.+)$")


def _cellules(ligne: str) -> list[str]:
    return [cellule.strip() for cellule in ligne.strip().strip("|").split("|")]


def _extraire(source: Path) -> dict[str, tuple[str, str]]:
    decisions: dict[str, tuple[str, str]] = {}
    for ligne in source.read_text(encoding="utf-8").splitlines():
        correspondance = MOTIF.match(ligne)
        if not correspondance:
            continue
        identifiant = correspondance.group(1)
        cellules = _cellules(ligne)
        if len(cellules) < 3:
            continue
        decision = re.sub(r"\*\*|`", "", cellules[1]).strip()
        if source.name == "ST_TAKT.md" and len(cellules) >= 5:
            consequence = re.sub(r"\*\*|`", "", cellules[4]).strip()
        else:
            consequence = re.sub(r"\*\*|`", "", cellules[2]).strip()
        if identifiant not in decisions:
            decisions[identifiant] = (decision, consequence)
    return decisions


def main() -> None:
    decisions: dict[str, tuple[str, str, str]] = {}
    for source in SOURCES:
        for identifiant, (decision, consequence) in _extraire(source).items():
            if identifiant not in decisions:
                decisions[identifiant] = (decision, consequence, source.name)

    lignes = [
        "<!-- Copyright (C) 2026 TAKT -->",
        "<!-- SPDX-License-Identifier: AGPL-3.0-only -->",
        "",
        "# Registre canonique des décisions TAKT",
        "",
        "Ce registre est la source de vérité des décisions. Il est généré par",
        "`docs/tools/build_decisions.py` à partir des Decision Logs indexés dans",
        "`docs/SF_TAKT.md` et `docs/ST_TAKT.md` et les documents conceptuels associés.",
        "",
        "| ID | Date | Statut | Décision | Conséquence technique | Documents impactés | Ticket backlog |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for identifiant in sorted(decisions):
        decision, consequence, source = decisions[identifiant]
        consequence = consequence.replace("|", "\\|")
        decision = decision.replace("|", "\\|")
        lignes.append(
            f"| {identifiant} | Oct 2026 | Figé | {decision} | {consequence} | {source} | TAKT-L00-05 |"
        )
    lignes.extend([
        "",
        "## Règle de maintenance",
        "",
        "Toute nouvelle décision doit d'abord être ajoutée à son Decision Log source,",
        "puis le registre canonique doit être régénéré. Une décision absente des",
        "sources ne doit pas être ajoutée directement dans ce fichier.",
        "",
    ])
    REGISTRE.write_text("\n".join(lignes), encoding="utf-8")
    print(f"✓ {REGISTRE.relative_to(RACINE)} : {len(decisions)} décisions")


if __name__ == "__main__":
    main()
