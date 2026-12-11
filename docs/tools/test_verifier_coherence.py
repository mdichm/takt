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
    verifier_decisions,
    verifier_inventaire_ecrans,
    verifier_preuves_tickets,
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


class TestDecisions(unittest.TestCase):
    """Vérifie le registre de décision unifié et ses Decision Logs sources."""

    def test_registre_valide_et_logs_sources_couverts(self) -> None:
        """Un registre canonique complet et cohérent est accepté."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            registre = racine / "DECISIONS.md"
            registre.write_text(
                "# Décisions\n\n"
                "| ID | Date | Statut | Décision | Conséquence technique | Documents impactés | Ticket backlog |\n"
                "| --- | --- | --- | --- | --- | --- | --- |\n"
                "| DL-01 | 2026-10-30 | Figé | Solver CP-SAT | Worker isolé | SF_TAKT.md | TAKT-L00-05 |\n"
                "| DL-TE-01 | 2026-10-30 | Figé | Stack frontend | React strict | ST_TAKT.md | TAKT-L00-05 |\n",
                encoding="utf-8",
            )
            sf = racine / "SF_TAKT.md"
            sf.write_text("| DL-01 | Solver CP-SAT | Worker isolé |\n", encoding="utf-8")
            st = racine / "ST_TAKT.md"
            st.write_text("| DL-TE-01 | Stack frontend | React strict |\n", encoding="utf-8")

            erreurs, avertissements = verifier_decisions(
                registre, [sf, st], minimum_decisions=2
            )

            self.assertEqual([], erreurs)
            self.assertEqual([], avertissements)

    def test_registre_trop_incomplet_ou_duplique(self) -> None:
        """Un registre sans décision complète ou avec identifiant dupliqué est signalé."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            registre = racine / "DECISIONS.md"
            registre.write_text(
                "| ID | Date | Statut | Décision | Conséquence technique | Documents impactés | Ticket backlog |\n"
                "| --- | --- | --- | --- | --- | --- | --- |\n"
                "| DL-01 | 2026-10-30 | Figé | A | B | C | D |\n"
                "| DL-01 | 2026-10-30 | Figé | A | B | C | D |\n",
                encoding="utf-8",
            )

            erreurs, _ = verifier_decisions(registre, [], minimum_decisions=3)

            self.assertTrue(any("3 décisions attendues" in erreur for erreur in erreurs))
            self.assertTrue(any("dupliqué" in erreur for erreur in erreurs))


class TestPreuvesTickets(unittest.TestCase):
    """Vérifie le manifeste de preuves des tickets terminés."""

    def test_manifeste_valide(self) -> None:
        """Un ticket terminé avec commit et rapport de clôture est accepté."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            rapport = racine / "docs/closures/TAKT-L00-01.md"
            rapport.parent.mkdir(parents=True)
            rapport.write_text("# Clôture\n", encoding="utf-8")
            manifeste = racine / "docs/ticket_evidence.json"
            manifeste.write_text(
                '{"tickets": [{"id": "TAKT-L00-01", "status": "Terminé", '
                '"commits": ["abc1234"], "closure_report": "docs/closures/TAKT-L00-01.md"}]}',
                encoding="utf-8",
            )

            erreurs, avertissements = verifier_preuves_tickets(
                manifeste,
                racine,
                tickets_attendus={
                    "TAKT-L00-01": type(
                        "TicketTest", (), {"id": "TAKT-L00-01", "status": "Terminé"}
                    )()
                },
            )

            self.assertEqual([], erreurs)
            self.assertEqual([], avertissements)

    def test_ticket_termine_sans_preuve(self) -> None:
        """Un ticket terminé sans commit ni rapport de clôture est signalé."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            (racine / "docs").mkdir()
            manifeste = racine / "docs/ticket_evidence.json"
            manifeste.write_text(
                '{"tickets": [{"id": "TAKT-L00-01", "status": "Terminé", '
                '"commits": [], "closure_report": null}]}',
                encoding="utf-8",
            )

            erreurs, _ = verifier_preuves_tickets(
                manifeste,
                racine,
                tickets_attendus={
                    "TAKT-L00-01": type(
                        "TicketTest", (), {"id": "TAKT-L00-01", "status": "Terminé"}
                    )()
                },
            )

            self.assertTrue(any("TAKT-L00-01" in erreur and "preuve" in erreur for erreur in erreurs))

    def test_ticket_inconnu_ou_statut_divergent(self) -> None:
        """Un ticket inconnu ou un statut divergent du manifeste est signalé."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            (racine / "docs").mkdir()
            manifeste = racine / "docs/ticket_evidence.json"
            manifeste.write_text(
                '{"tickets": [{"id": "TAKT-L00-01", "status": "À faire", '
                '"commits": [], "closure_report": null}, '
                '{"id": "TAKT-L99-99", "status": "Terminé", '
                '"commits": [], "closure_report": null}]}',
                encoding="utf-8",
            )

            erreurs, _ = verifier_preuves_tickets(
                manifeste,
                racine,
                tickets_attendus={
                    "TAKT-L00-01": type(
                        "TicketTest", (), {"id": "TAKT-L00-01", "status": "Terminé"}
                    )()
                },
            )

            self.assertTrue(any("TAKT-L99-99" in erreur and "inconnu" in erreur for erreur in erreurs))
            self.assertTrue(any("TAKT-L00-01" in erreur and "statut" in erreur for erreur in erreurs))

    def test_ticket_non_termine_sans_rapport_de_cloture(self) -> None:
        """Un ticket non terminé ne doit pas déclarer de rapport de clôture."""
        with tempfile.TemporaryDirectory() as dossier:
            racine = Path(dossier)
            (racine / "docs").mkdir()
            manifeste = racine / "docs/ticket_evidence.json"
            manifeste.write_text(
                '{"tickets": [{"id": "TAKT-L00-01", "status": "En cours", '
                '"commits": [], "closure_report": "docs/closures/TAKT-L00-01.md"}]}',
                encoding="utf-8",
            )

            erreurs, _ = verifier_preuves_tickets(
                manifeste,
                racine,
                tickets_attendus={
                    "TAKT-L00-01": type(
                        "TicketTest", (), {"id": "TAKT-L00-01", "status": "En cours"}
                    )()
                },
            )

            self.assertTrue(any("rapport de clôture" in erreur for erreur in erreurs))


if __name__ == "__main__":
    unittest.main()
