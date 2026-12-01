# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
import json, sys
allowlist_ids = {1139528, 1241260, 1241261, 1250823, 1109842, 1113635, 1113636, 1113996, 1121089, 1193790, 1193793, 1243083, 1115554, 1115806, 1120654, 1123911, 1138115, 1193727, 1242658, 1243066, 1243073, 1248071, 1251030, 1251043}
with open(sys.argv[1]) as f:
    data = json.load(f)
advisories = data.get("advisories", {})
non_justified = []
for adv_id, adv in advisories.items():
    sev = adv.get("severity", "").lower()
    if sev not in ("critical", "high"):
        continue
    if int(adv_id) not in allowlist_ids:
        non_justified.append((adv_id, adv.get("module_name", "?"), sev))
if non_justified:
    print("VULNERABILITES NON JUSTIFIEES:")
    for aid, mod, sev in non_justified:
        print("  %s | %s | %s" % (aid, mod, sev))
    sys.exit(1)
print("OK: Toutes les vulnerabilites critical/high sont couvertes par l allowlist.")
non_justified = []
for adv_id, adv in advisories.items():
    sev = adv.get("severity", "").lower()
    if sev not in ("critical", "high"):
        continue
    if int(adv_id) not in allowlist_ids:
        non_justified.append((adv_id, adv.get("module_name", "?"), sev))
if non_justified:
    print("VULNERABILITES NON JUSTIFIEES:")
    for aid, mod, sev in non_justified:
        print("  %s | %s | %s" % (aid, mod, sev))
    sys.exit(1)
print("OK: Toutes les vulnerabilites critical/high sont couvertes par l allowlist.")
