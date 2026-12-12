# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only

"""Constructeur déterministe de hints CP-SAT pour le solveur TAKT."""

from __future__ import annotations

import json
from collections import defaultdict
from typing import Any


def build_deterministic_hint(derived: dict[str, Any]) -> list[dict[str, Any]]:
    """Construit un placement hebdomadaire déterministe, ou une liste vide.

    Le constructeur utilise une répartition ronde des occurrences sur les jours,
    puis un placement glouton par jour. Les Teachers et groupes sont équilibrés
    par l'ordre stable des identifiants ; les salles sont choisies dans l'ordre
    du fichier dérivé.
    """
    activities = sorted(derived["activities"], key=lambda a: a["id"])
    teachers = {t["id"]: t for t in derived["teachers"]}
    groups = {g["id"]: g for g in derived["groups"]}
    rooms = derived["rooms"]
    subjects = {s["id"]: s for s in derived["subjects"]}
    days = int(derived["timeGrid"]["totalSlots"]) // int(
        derived["metadata"]["slotsPerDay"]
    )
    slots_per_day = int(derived["metadata"]["slotsPerDay"])

    forced_day: dict[str, int] = {}
    forced_start: dict[str, int] = {}
    forced_room: dict[str, str] = {}
    for lock in derived.get("locks", []):
        if not lock.get("isActive", True):
            continue
        activity_id = lock["activityId"]
        try:
            value = json.loads(lock["value"]) if isinstance(lock["value"], str) else lock["value"]
        except (TypeError, json.JSONDecodeError):
            continue
        if lock["lockType"] == "TIMESLOT" and isinstance(value, dict):
            day = int(value["day"])
            slot = int(value["slot"])
            if 0 <= day < days and 0 <= slot < slots_per_day:
                forced_day[activity_id] = day
                forced_start[activity_id] = slot
        elif lock["lockType"] == "ROOM":
            room_id = value if isinstance(value, str) else value.get("roomId")
            if isinstance(room_id, str):
                forced_room[activity_id] = room_id

    day_load = [0.0] * days
    activity_days: dict[str, list[int]] = {}
    for activity in activities:
        aid = activity["id"]
        duration = int(activity["durationSlots"])
        volume = int(activity["weeklyVolume"])
        if aid in forced_day:
            selected = [forced_day[aid]]
            remaining_days = [
                day for day in sorted(
                    range(days), key=lambda d: (day_load[d], d)
                ) if day != forced_day[aid]
            ]
            selected.extend(remaining_days[: max(0, volume - 1)])
        else:
            candidates = sorted(range(days), key=lambda d: (day_load[d], d))
            selected = candidates[: min(volume, days)]
        activity_days[aid] = selected
        for day in selected:
            day_load[day] += duration

    teacher_busy: dict[tuple[str, int, int], str] = {}
    group_busy: dict[tuple[str, int, int], str] = {}
    room_busy: dict[tuple[str, int, int], str] = {}
    placements: list[dict[str, Any]] = []

    by_day: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for activity in activities:
        for day in activity_days[activity["id"]]:
            by_day[day].append(activity)

    for day in range(days):
        daily = sorted(
            by_day[day],
            key=lambda a: (
                0 if a["id"] in forced_start else 1,
                -int(a["durationSlots"]),
                -len(a["groupIds"]),
                a["id"],
            ),
        )
        for activity in daily:
            aid = activity["id"]
            duration = int(activity["durationSlots"])
            teacher_id = activity["teacherIds"][0]
            group_ids = list(activity["groupIds"])
            max_group_size = max((groups[g]["size"] for g in group_ids), default=0)
            required_equipment = set(subjects[activity["subjectId"]].get("equipment", []))
            candidates = [
                room for room in rooms
                if (
                    activity["roomType"] == "ANY"
                    or room["type"] == activity["roomType"]
                )
                and room["capacity"] >= max_group_size
                and required_equipment.issubset(set(room.get("equipment", [])))
                and (aid not in forced_room or room["id"] == forced_room[aid])
            ]

            selected_slot: int | None = None
            selected_room: dict[str, Any] | None = None
            requested_slot = forced_start.get(aid)
            slot_order = (
                [requested_slot] if requested_slot is not None
                else list(range(slots_per_day - duration + 1))
            )
            for slot in slot_order:
                if selected_room is not None:
                    break
                if slot < 0 or slot + duration > slots_per_day:
                    continue
                if any(
                    (teacher_id, day, occupied) in teacher_busy
                    for occupied in range(slot, slot + duration)
                ):
                    continue
                if any(
                    (group_id, day, occupied) in group_busy
                    for group_id in group_ids
                    for occupied in range(slot, slot + duration)
                ):
                    continue
                unavailable = teachers[teacher_id].get("unavailableSlots", [])
                if any(
                    entry.get("day") == day
                    and (
                        entry.get("allDay")
                        or any(occupied in entry.get("slots", []) for occupied in range(slot, slot + duration))
                    )
                    for entry in unavailable
                ):
                    continue
                for room in candidates:
                    if all(
                        (room["id"], day, occupied) not in room_busy
                        for occupied in range(slot, slot + duration)
                    ):
                        selected_slot = slot
                        selected_room = room
                        break
            if selected_slot is None or selected_room is None:
                raise RuntimeError(
                    f"Placement impossible pour l'activité {aid} le jour {day}"
                )

            for occupied in range(selected_slot, selected_slot + duration):
                teacher_busy[(teacher_id, day, occupied)] = aid
                for group_id in group_ids:
                    group_busy[(group_id, day, occupied)] = aid
                room_busy[(selected_room["id"], day, occupied)] = aid
            placements.append({
                "activityId": aid,
                "day": day,
                "slot": selected_slot,
                "roomId": selected_room["id"],
                "teacherId": teacher_id,
            })

    placements.sort(key=lambda p: (p["activityId"], p["day"], p["slot"]))
    return placements
