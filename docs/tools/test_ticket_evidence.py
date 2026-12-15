#!/usr/bin/env python3
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
"""Non-régression du manifeste des preuves après un squash-merge.

Le manifeste liste les SHA des commits qui citent chaque ticket. Un
squash-merge réécrit l'historique : les SHA changent à chaque fusion. Le
manifeste ne doit donc **jamais** être versionné, sinon la CI casse après
chaque fusion et impose une PR de stabilisation sans fin.

Ces tests vérifient que :

- le manifeste est écrit dans ``dist/``, dossier ignoré par Git ;
- un squash-merge change bien le contenu du manifeste régénéré ;
- aucun fichier suivi par Git n'est modifié par cette régénération ;
- la CI ne compare plus le manifeste à une version versionnée.
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_ticket_evidence import generer_manifeste  # noqa: E402

ID_TICKET = "TAKT-L99-01"


class TicketSimule:
    """Ticket minimal accepté par le générateur de preuves."""

    id = ID_TICKET
    status = "Terminé"
    titre = "Ticket de test"
    sp = 1
    exigences = ["GG-01"]


def _git(depot: Path, *arguments: str) -> str:
    resultat = subprocess.run(
        ["git", *arguments],
        cwd=depot,
        check=True,
        capture_output=True,
        text=True,
    )
    return resultat.stdout.strip()


class TestManifesteHorsVersionnement(unittest.TestCase):
    """Le manifeste est un artefact volatile, jamais un fichier suivi."""

    def test_manifeste_reel_est_dans_dist_et_ignore_par_git(self) -> None:
        """Le manifeste du dépôt vit dans dist/ et n'est pas suivi par Git."""
        chemin = RACINE / "dist" / "ticket_evidence.json"
        generer_manifeste()

        self.assertTrue(chemin.is_file(), "Le manifeste doit être généré dans dist/")
        self.assertFalse(
            (RACINE / "docs" / "ticket_evidence.json").exists(),
            "Le manifeste ne doit plus être versionné dans docs/",
        )
        suivi = _git(RACINE, "ls-files", "--", "dist/ticket_evidence.json")
        self.assertEqual("", suivi, "Le manifeste ne doit pas être suivi par Git")
        ignore = subprocess.run(
            ["git", "check-ignore", "-q", "dist/ticket_evidence.json"],
            cwd=RACINE,
        )
        self.assertEqual(
            0,
            ignore.returncode,
            "dist/ticket_evidence.json doit être ignoré par Git",
        )

    def test_ci_ne_compare_plus_le_manifeste_versionne(self) -> None:
        """Le workflow CI ne doit plus_diff sur un manifeste versionné."""
        workflow = (RACINE / ".github" / "workflows" / "ci.yml").read_text(
            encoding="utf-8"
        )

        self.assertNotIn(
            "docs/ticket_evidence.json",
            workflow,
            "La CI ne doit pas comparer un manifeste dépendant de l'historique",
        )
        self.assertIn(
            "dist/ticket_evidence.json",
            workflow,
            "La CI doit publier le manifeste régénéré comme artefact",
        )


class TestSquashMerge(unittest.TestCase):
    """Un squash-merge change le manifeste sans impacter les fichiers suivis."""

    def _initialiser_depot(self, depot: Path) -> str:
        """Crée un dépôt Git minimal et retourne le SHA de la base."""
        _git(depot, "init", "--initial-branch=main")
        _git(depot, "config", "user.email", "test@takt.local")
        _git(depot, "config", "user.name", "TAKT Test")
        (depot / ".gitignore").write_text("dist/\n", encoding="utf-8")
        _git(depot, "add", ".gitignore")
        _git(depot, "commit", "-m", "chore: base")
        return _git(depot, "rev-parse", "HEAD")

    def _commits_du_manifeste(self, depot: Path) -> list[str]:
        """Retourne les SHA listés dans le manifeste régénéré."""
        chemin = generer_manifeste([TicketSimule()], depot)
        donnees = json.loads(chemin.read_text(encoding="utf-8"))
        return list(donnees["tickets"][0]["commits"])

    def test_squash_change_le_manifeste_sans_fichier_suivi_modifie(self) -> None:
        """Après squash, le manifeste change mais Git reste propre."""
        with tempfile.TemporaryDirectory() as dossier:
            depot = Path(dossier)
            sha_base = self._initialiser_depot(depot)

            # Branche de ticket : le commit cite l'identifiant du ticket.
            _git(depot, "checkout", "-b", "feat/ticket")
            (depot / "implémentation.txt").write_text("contenu\n", encoding="utf-8")
            _git(depot, "add", "implémentation.txt")
            _git(depot, "commit", "-m", f"feat({ID_TICKET}): implémentation")
            sha_branche = _git(depot, "rev-parse", "HEAD")

            commits_branche = self._commits_du_manifeste(depot)
            self.assertIn(sha_branche, commits_branche)

            # Squash-merge : l'historique est réécrit, le SHA change.
            _git(depot, "checkout", "main")
            _git(depot, "merge", "--squash", "feat/ticket")
            _git(depot, "commit", "-m", f"feat({ID_TICKET}): implémentation (#1)")
            sha_squash = _git(depot, "rev-parse", "HEAD")

            self.assertNotEqual(sha_base, sha_squash)
            self.assertNotEqual(sha_branche, sha_squash)

            commits_squash = self._commits_du_manifeste(depot)
            self.assertIn(sha_squash, commits_squash)
            self.assertNotIn(
                sha_branche,
                commits_squash,
                "Le SHA de branche ne doit plus figurer après le squash",
            )

            # Aucun fichier suivi par Git n'est modifié par la régénération.
            ecarts = _git(depot, "status", "--porcelain")
            self.assertEqual(
                "",
                ecarts,
                "La régénération du manifeste ne doit modifier aucun fichier suivi",
            )


if __name__ == "__main__":
    unittest.main()
