#!/usr/bin/env python3
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
"""Vérifie que toutes les vulnérabilités critical/high de `pnpm audit` sont couvertes par l'allowlist.

L'allowlist est la source de vérité unique : scripts/security-allowlist.json
(chaque entrée : id, module, severity, justification, ticket, echeance).
"""
import json
import os
import sys

RACINE = os.path.dirname(os.path.abspath(__file__))
ALLOWLIST_PATH = os.path.join(RACINE, "security-allowlist.json")


def charger_allowlist():
    with open(ALLOWLIST_PATH, encoding="utf-8") as f:
        return json.load(f)


def verifier(audit_json_path, allowlist):
    ids_couverts = {str(e["id"]) for e in allowlist["entrees"]}
    with open(audit_json_path, encoding="utf-8") as f:
        data = json.load(f)
    advisories = data.get("advisories", {})
    non_justifies = []
    for adv_id, adv in advisories.items():
        sev = str(adv.get("severity", "")).lower()
        if sev not in ("critical", "high"):
            continue
        if str(adv_id) not in ids_couverts:
            non_justifies.append((str(adv_id), adv.get("module_name", "?"), sev))
    return non_justifies


def main():
    if len(sys.argv) < 2:
        print("Usage: check_audit.py <fichier-audit.json>", file=sys.stderr)
        sys.exit(2)
    audit_json_path = sys.argv[1]
    allowlist = charger_allowlist()
    non_justifies = verifier(audit_json_path, allowlist)
    if non_justifies:
        print("VULNERABILITES CRITICAL/HIGH NON JUSTIFIEES:")
        for aid, mod, sev in non_justifies:
            print(f"  {aid} | {mod} | {sev}")
        sys.exit(1)
    print("OK: Toutes les vulnerabilites critical/high sont couvertes par l allowlist.")


if __name__ == "__main__":
    main()
