# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
# FIXTURE DE TEST - CAS CONFORME TE-SEC-01
# Ce fichier ne contient aucun acces Prisma : ne doit pas declencher d'alerte.

from __future__ import annotations

import argparse
import sys


def main() -> None:
    parser = argparse.ArgumentParser(prog="solver.cp_sat_model")
    parser.add_argument("--input", help="fichier derive JSON")
    args = parser.parse_args()
    print("solver conforme (pas de Prisma)")


if __name__ == "__main__":
    main()