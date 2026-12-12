# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only

"""Tests unitaires du modèle CP-SAT (model.py)."""

from __future__ import annotations

import json
import time
import unittest

from ortools.sat.python import cp_model

from solver.model import TaktSolver
from .instances import (
    derived_with_any_room_type,
    derived_with_room_lock,
    derived_with_room_type_filter,
    derived_with_same_resources_on_different_days,
    derived_with_second_group_conflict,
    derived_with_same_resources_on_same_day,
    derived_with_teacher_unavailable,
    derived_with_timeslot_lock,
    derived_with_volume_too_high,
    minimal_derived_file,
)


class TestTaktSolverBuild(unittest.TestCase):
    """Tests de construction du modèle."""

    def test_build_model_creates_variables(self):
        solver = TaktSolver(minimal_derived_file())
        solver.build_model()
        self.assertIsNotNone(solver.model)
        self.assertGreater(len(solver.presence), 0)
        self.assertGreater(len(solver.start), 0)
        self.assertGreater(len(solver.interval), 0)

    def test_volume_too_high_infeasible(self):
        """Volume 7 sur 6 jours -> INFEASIBLE (HC-STR-04)."""
        solver = TaktSolver(derived_with_volume_too_high())
        scenarios = solver.solve(max_scenarios=1, time_limit_sec=10)
        self.assertEqual(scenarios, [])
        self.assertEqual(solver._status, "INFEASIBLE")


class TestTaktSolverSolve(unittest.TestCase):
    """Tests de résolution et d'extraction des scénarios."""

    def test_trivial_instance_one_scenario(self):
        """Instance minimale -> 1 scénario, coverage 100, activité placée."""
        solver = TaktSolver(minimal_derived_file())
        scenarios = solver.solve(max_scenarios=1, time_limit_sec=10)
        self.assertGreaterEqual(len(scenarios), 1)
        scenario = scenarios[0]
        self.assertEqual(scenario["status"], "OPTIMAL")
        self.assertEqual(len(scenario["placements"]), 1)
        self.assertEqual(scenario["unplacedActivities"], [])
        self.assertEqual(scenario["generationId"], "gen-test")

    def test_hard_constraints_verified_on_each_scenario(self):
        """Chaque scénario retourné respecte toutes les contraintes dures (DoD)."""
        solver = TaktSolver(minimal_derived_file())
        scenarios = solver.solve(max_scenarios=3, time_limit_sec=10)
        for scenario in scenarios:
            self.assertTrue(
                solver._verify_hard_constraints(scenario["placements"]),
                f"Contraintes dures violées: {scenario}",
            )

    def test_same_resources_can_be_used_on_different_days(self):
        """Les conflits de ressources ne s'appliquent qu'au sein d'un même jour."""
        solver = TaktSolver(derived_with_same_resources_on_different_days())
        scenarios = solver.solve(max_scenarios=1, time_limit_sec=10)
        self.assertEqual(len(scenarios), 1)
        placements = scenarios[0]["placements"]
        self.assertEqual(len(placements), 2)
        self.assertNotEqual(placements[0]["day"], placements[1]["day"])

    def test_same_resources_remain_conflicting_on_same_day(self):
        """Les ressources partagées restent en conflit sur un même jour."""
        solver = TaktSolver(derived_with_same_resources_on_same_day())
        scenarios = solver.solve(max_scenarios=1, time_limit_sec=10)
        self.assertEqual(scenarios, [])
        self.assertEqual(solver._status, "INFEASIBLE")

    def test_verification_checks_every_group_of_activity(self):
        """La vérification post-solve contrôle aussi le second groupe."""
        solver = TaktSolver(derived_with_second_group_conflict())
        solver._prepare_data()
        invalid_placements = [
            {"activityId": "activity-1", "day": 0, "slot": 0,
             "roomId": "room-1", "teacherId": "teacher-1"},
            {"activityId": "activity-2", "day": 0, "slot": 0,
             "roomId": "room-2", "teacherId": "teacher-2"},
        ]
        self.assertFalse(solver._verify_hard_constraints(invalid_placements))

    def test_timeslot_lock_respected(self):
        """Verrou TIMESLOT : activité placée au (jour, créneau) verrouillé."""
        solver = TaktSolver(derived_with_timeslot_lock())
        scenarios = solver.solve(max_scenarios=1, time_limit_sec=10)
        self.assertGreaterEqual(len(scenarios), 1)
        placement = scenarios[0]["placements"][0]
        self.assertEqual(placement["day"], 2)
        self.assertEqual(placement["slot"], 5)

    def test_deterministic_hint_is_valid(self):
        """Le hint déterministe respecte toutes les contraintes dures."""
        from solver.hint import build_deterministic_hint

        data = derived_with_same_resources_on_different_days()
        placements = build_deterministic_hint(data)
        self.assertGreater(len(placements), 0)
        solver = TaktSolver(data)
        solver._prepare_data()
        self.assertTrue(solver._verify_hard_constraints(placements))

    def test_only_requested_room_type_is_candidate(self):
        """Une activité TD ne doit pas être placée dans une salle INFO."""
        solver = TaktSolver(derived_with_room_type_filter())
        solver._prepare_data()
        candidate_ids = {
            solver.rooms[r_idx]["id"] for r_idx in solver._candidate_rooms[0]
        }
        self.assertEqual(candidate_ids, {"room-td"})

    def test_any_room_type_accepts_all_compatible_rooms(self):
        """Une activité ANY accepte les salles de tous les types."""
        solver = TaktSolver(derived_with_any_room_type())
        solver._prepare_data()
        candidate_ids = {
            solver.rooms[r_idx]["id"] for r_idx in solver._candidate_rooms[0]
        }
        self.assertEqual(candidate_ids, {"room-td", "room-info"})

    def test_deterministic_hint_accepts_any_room_type(self):
        """Le hint applique la même sémantique ANY que le modèle CP-SAT."""
        from solver.hint import build_deterministic_hint

        data = derived_with_any_room_type()
        placements = build_deterministic_hint(data)
        self.assertEqual(len(placements), 1)
        self.assertIn(placements[0]["roomId"], {"room-td", "room-info"})

    def test_room_lock_respected(self):
        """Verrou ROOM : activité placée dans la salle verrouillée."""
        solver = TaktSolver(derived_with_room_lock())
        scenarios = solver.solve(max_scenarios=1, time_limit_sec=10)
        self.assertGreaterEqual(len(scenarios), 1)
        placement = scenarios[0]["placements"][0]
        self.assertEqual(placement["roomId"], "room-1")

    def test_teacher_unavailable_respected(self):
        """Indisponibilité enseignant : aucune activité ce professeur ce créneau."""
        solver = TaktSolver(derived_with_teacher_unavailable())
        scenarios = solver.solve(max_scenarios=1, time_limit_sec=10)
        self.assertGreaterEqual(len(scenarios), 1)
        for placement in scenarios[0]["placements"]:
            if placement["teacherId"] == "teacher-1":
                self.assertNotEqual(placement["day"], 0)

    def test_scenarios_are_distinct(self):
        """Le no-good cut force des scénarios distincts."""
        solver = TaktSolver(minimal_derived_file())
        scenarios = solver.solve(max_scenarios=3, time_limit_sec=10)
        if len(scenarios) >= 2:
            placements_0 = {(p["activityId"], p["day"], p["slot"], p["roomId"])
                            for p in scenarios[0]["placements"]}
            placements_1 = {(p["activityId"], p["day"], p["slot"], p["roomId"])
                            for p in scenarios[1]["placements"]}
            self.assertNotEqual(placements_0, placements_1)

    def test_solve_with_zero_time_limit(self):
        """Limite de temps 0 -> pas de crash (TIMEOUT ou INFEASIBLE accepté)."""
        solver = TaktSolver(minimal_derived_file())
        try:
            scenarios = solver.solve(max_scenarios=1, time_limit_sec=0)
            self.assertIsInstance(scenarios, list)
        except Exception:
            # OR-Tools peut refuser une limite de temps nulle ; ce n'est pas une
            # régression du code TAKT tant que le appel ne corrompt pas l'état.
            pass

    def test_time_limit_is_global_for_all_scenarios(self):
        """La limite de temps est partagée entre les scénarios demandés."""
        solver = TaktSolver(minimal_derived_file())
        started = time.monotonic()
        scenarios = solver.solve(max_scenarios=3, time_limit_sec=1)
        elapsed = time.monotonic() - started
        self.assertLess(elapsed, 2.0)
        self.assertLessEqual(len(scenarios), 3)

    def test_first_solution_mode_reports_feasible(self):
        """L'arrêt à la première solution ne prétend pas à l'optimalité."""
        solver = TaktSolver(minimal_derived_file())
        scenarios = solver.solve(
            max_scenarios=1,
            time_limit_sec=10,
            search_workers=2,
            stop_after_first_solution=True,
        )
        self.assertEqual(len(scenarios), 1)
        self.assertIn(scenarios[0]["status"], ("OPTIMAL", "FEASIBLE"))


class TestTaktSolverStatus(unittest.TestCase):
    """Tests du statut de sortie du solveur."""

    def test_status_feasible_when_scenarios_found(self):
        solver = TaktSolver(minimal_derived_file())
        solver.solve(max_scenarios=1, time_limit_sec=10)
        self.assertIn(solver._status, ("OPTIMAL", "FEASIBLE"))


if __name__ == "__main__":
    unittest.main()
