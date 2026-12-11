#!/usr/bin/env python3
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
"""Tests du contrôle de cohérence de l'inventaire des 29 écrans."""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from verifier_coherence import (
    CATEGORIES_SCREENS,
    verifier_inventaire_ecrans,
    verifier_resume_backlog,
)


class TestInventaireEcrans(unittest.TestCase):
    """Vérifie la parité entre les quatre sources de l'inventaire EC-*."""

    def creer_source(self, racine: Path, nom: str, codes: list[str], prefixe: str = "") -> Path:
        """Crée une source minimaliste contenant les codes attendus."""
        chemin = racine / nom
        corps = "\n".join(f"{prefixe}`{code}`" for code in codes)
        chemin.write_text(corps, encoding="utf-8")
        return chemin

    def test_inventaire_coherent(self) -> None:
        """Un inventaire identique dans toutes les sources est accepté."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            codes = [
                "EC-COM-01", "EC-COM-02", "EC-COM-03",
                "EC-ADM-01", "EC-ADM-02", "EC-ADM-03", "EC-ADM-04",
                "EC-GES-01", "EC-GES-02", "EC-GES-03", "EC-GES-04",
                "EC-GES-05", "EC-GES-06", "EC-GES-07", "EC-GES-08",
                "EC-GES-09", "EC-GES-10", "EC-GES-11", "EC-GES-12",
                "EC-RDEP-01", "EC-RDEP-02", "EC-RDEP-03", "EC-RDEP-04",
                "EC-RDEP-05",
                "EC-DIR-01", "EC-DIR-02", "EC-DIR-03", "EC-DIR-04",
                "EC-DIR-05",
            ]
            self.creer_source(racine, "arborescence.md", codes)
            self.creer_source(racine, "wireframes.md", codes)
            self.creer_source(racine, "specs.md", codes)
            self.creer_source(racine, "routes.ts", codes, prefixe="code: '")

            erreurs, avertissements = verifier_inventaire_ecrans(
                racine / "arborescence.md",
                racine / "wireframes.md",
                racine / "specs.md",
                racine / "routes.ts",
            )

            self.assertEqual([], erreurs)
            self.assertEqual([], avertissements)

    def test_code_manquant_dans_une_source(self) -> None:
        """Un code absent d'une seule source produit une erreur explicite."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            codes = [f"EC-GES-{index:02d}" for index in range(1, 13)]
            self.creer_source(racine, "arborescence.md", codes)
            self.creer_source(racine, "wireframes.md", codes[:-1])
            self.creer_source(racine, "specs.md", codes)
            self.creer_source(racine, "routes.ts", codes, prefixe="code: '")

            erreurs, _ = verifier_inventaire_ecrans(
                racine / "arborescence.md",
                racine / "wireframes.md",
                racine / "specs.md",
                racine / "routes.ts",
            )

            self.assertTrue(any("EC-GES-12" in erreur and "wireframes" in erreur for erreur in erreurs))

    def test_code_supplementaire_presente_dans_une_source(self) -> None:
        """Un code surnuméraire dans une seule source est signalé."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            codes = [f"EC-GES-{index:02d}" for index in range(1, 13)]
            self.creer_source(racine, "arborescence.md", codes)
            self.creer_source(racine, "wireframes.md", [*codes, "EC-GES-13"])
            self.creer_source(racine, "specs.md", codes)
            self.creer_source(racine, "routes.ts", codes, prefixe="code: '")

            erreurs, _ = verifier_inventaire_ecrans(
                racine / "arborescence.md",
                racine / "wireframes.md",
                racine / "specs.md",
                racine / "routes.ts",
            )

            self.assertTrue(any("EC-GES-13" in erreur and "wireframes" in erreur for erreur in erreurs))

    def test_categories_incoherentes(self) -> None:
        """La décomposition canonique doit rester 3 + 4 + 12 + 5 + 5."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            codes = [
                "EC-COM-01", "EC-COM-02", "EC-COM-03",
                "EC-ADM-01", "EC-ADM-02", "EC-ADM-03", "EC-ADM-04",
                "EC-GES-01", "EC-GES-02", "EC-GES-03", "EC-GES-04",
                "EC-GES-05", "EC-GES-06", "EC-GES-07", "EC-GES-08",
                "EC-GES-09", "EC-GES-10", "EC-GES-11", "EC-GES-12",
                "EC-RDEP-01", "EC-RDEP-02", "EC-RDEP-03", "EC-RDEP-04",
                "EC-RDEP-05",
                "EC-DIR-01", "EC-DIR-02", "EC-DIR-03", "EC-DIR-04",
                "EC-DIR-05",
            ]
            self.creer_source(racine, "arborescence.md", codes)
            self.creer_source(racine, "wireframes.md", codes)
            self.creer_source(racine, "specs.md", codes)
            self.creer_source(racine, "routes.ts", codes, prefixe="code: '")

            erreurs, _ = verifier_inventaire_ecrans(
                racine / "arborescence.md",
                racine / "wireframes.md",
                racine / "specs.md",
                racine / "routes.ts",
                categories_attendues={"COM": 2},
            )

            self.assertTrue(any("catégories" in erreur for erreur in erreurs))

    def test_total_canonique_attendu(self) -> None:
        """Le nombre d'écrans canoniques reste verrouillé à 29."""
        self.assertEqual(29, sum(CATEGORIES_SCREENS.values()))

    def test_total_backlog_incoherent(self) -> None:
        """Un total de résumé qui diverge de la source Python est signalé."""
        contenu = (
            "| **L00** | Arbitrage | 1 | 2 | P0 | J10 | — |\n"
            "|         | **TOTAL** | **99** | **999** | | | |\n"
        )

        erreurs = verifier_resume_backlog(contenu)

        self.assertTrue(any("tickets réels" in erreur for erreur in erreurs))
        self.assertTrue(any("SP réels" in erreur for erreur in erreurs))


if __name__ == "__main__":
    unittest.main()
