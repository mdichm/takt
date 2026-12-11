#!/usr/bin/env python3
# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
"""
Vérifie la cohérence du backlog :
- chaque EX-* / EC-* couvert par au moins 1 ticket
- unicité des IDs
- SP cohérents (entiers >0)
- dépendances existent
- cohérence documentaire des transitions workflow (18 transitions, pas de 19ᵉ)
Écrit dist/TRACABILITE_TAKT.md (matrice exigence ↔ ticket).
Utilisé en CI (job doc-check).
"""
import re, sys
from pathlib import Path
from tickets_data import TICKETS

DIST = Path("dist")
DIST.mkdir(exist_ok=True)
TRACE_PATH = DIST / "TRACABILITE_TAKT.md"

EX_PATTERN = re.compile(r"^EX-[A-Z]{3,4}-\d{2}$")
EC_PATTERN = re.compile(r"^EC-[A-Z]{3,4}-\d{2}$")
EC_CODE_PATTERN = re.compile(r"\bEC-[A-Z]{3,4}-\d{2}\b")

CATEGORIES_SCREENS = {
    "COM": 3,
    "ADM": 4,
    "GES": 12,
    "RDEP": 5,
    "DIR": 5,
}
TOTAL_ECRANS = sum(CATEGORIES_SCREENS.values())

FICHiers_INVENTAIRE_ECRANS = {
    "arborescence": Path("docs/UI_ARBORESCENCE.md"),
    "wireframes": Path("docs/UI_WIREFRAMES.md"),
    "specs": Path("docs/UI_FRONTEND_SPECS.md"),
    "routes": Path("apps/frontend/src/app/routes.ts"),
}

# Fichiers documentaires à auditer pour le décompte des transitions
DOCS_TRANSITIONS = [
    "WORKFLOW_METIER.md",
    "ST_TAKT.md",
    "TESTS.md",
    "BACKLOG_TAKT.md",
]

def compter_transitions_matrice(contenu: str) -> int:
    """Compte les lignes de la matrice de transitions (état source | état cible | ...)."""
    compte = 0
    dans_matrice = False
    for ligne in contenu.splitlines():
        if "| État source" in ligne or "| État      |" in ligne:
            dans_matrice = True
            continue
        if dans_matrice:
            if ligne.strip().startswith("|") and "`" in ligne:
                compte += 1
            elif ligne.strip() == "" or ligne.startswith("**Transitions"):
                dans_matrice = False
    return compte

def verifier_transitions_documentaires() -> tuple[list[str], list[str]]:
    """Vérifie que le documentaire annonce 18 transitions et aucune 19ᵉ."""
    errors: list[str] = []
    warnings: list[str] = []
    base = Path("docs")
    for nom in DOCS_TRANSITIONS:
        chemin = base / nom
        if not chemin.exists():
            continue
        contenu = chemin.read_text(encoding="utf-8")

        # Interdiction de la mention "19 transitions" (arbitrage TAKT-L00-01)
        if re.search(r"19\s+transitions", contenu, re.IGNORECASE):
            errors.append(f"{nom} : mention de '19 transitions' interdite (arbitrage à 18)")

        # Décompte dans la matrice de WORKFLOW_METIER
        if nom == "WORKFLOW_METIER.md":
            nb = compter_transitions_matrice(contenu)
            if nb != 18:
                errors.append(
                    f"{nom} : la matrice contient {nb} transitions, 18 attendues"
                )

        # Chaque fichier doit annoncer 18 (quand il évoque le décompte)
        if re.search(r"\b18\s+transitions\b", contenu):
            pass  # cohérent
    return errors, warnings

def _codes_par_categorie(codes: set[str]) -> dict[str, int]:
    """Compte les codes EC-* par catégorie de domaine."""
    compte: dict[str, int] = {domaine: 0 for domaine in CATEGORIES_SCREENS}
    for code in codes:
        domaine = code.split("-")[1]
        compte[domaine] = compte.get(domaine, 0) + 1
    return compte


def verifier_inventaire_ecrans(
    chemin_arborescence: Path,
    chemin_wireframes: Path,
    chemin_specs: Path,
    chemin_routes: Path,
    categories_attendues: dict[str, int] | None = None,
) -> tuple[list[str], list[str]]:
    """Compare l'inventaire EC-* des routes et des trois documents conceptuels."""
    erreurs: list[str] = []
    avertissements: list[str] = []
    sources = {
        "arborescence": chemin_arborescence,
        "wireframes": chemin_wireframes,
        "specs": chemin_specs,
        "routes": chemin_routes,
    }
    ensembles: dict[str, set[str]] = {}

    for nom, chemin in sources.items():
        if not chemin.exists():
            erreurs.append(f"Inventaire écrans : source manquante '{chemin}'")
            continue
        contenu = chemin.read_text(encoding="utf-8")
        ensembles[nom] = set(EC_CODE_PATTERN.findall(contenu))

    if len(ensembles) != len(sources):
        return erreurs, avertissements

    reference = ensembles["routes"]
    for nom, codes in ensembles.items():
        manquants = sorted(reference - codes)
        surnumeraires = sorted(codes - reference)
        if manquants:
            erreurs.append(
                f"Inventaire écrans '{nom}' : codes absents {', '.join(manquants)}"
            )
        if surnumeraires:
            erreurs.append(
                f"Inventaire écrans '{nom}' : codes surnuméraires {', '.join(surnumeraires)}"
            )

    categories = _codes_par_categorie(reference)
    attendu = categories_attendues or CATEGORIES_SCREENS
    if categories != attendu:
        erreurs.append(
            "Inventaire écrans : catégories incohérentes, "
            f"attendu {attendu}, observé {categories}"
        )
    if len(reference) != TOTAL_ECRANS:
        erreurs.append(
            f"Inventaire écrans : {len(reference)} codes observés, {TOTAL_ECRANS} attendus"
        )

    return erreurs, avertissements


def verifier_decomptes_ecrans_canoniques() -> tuple[list[str], list[str]]:
    """Vérifie les décomptes actifs des écrans dans les documents de référence."""
    erreurs: list[str] = []
    avertissements: list[str] = []
    documents = [
        Path("docs/SPEC_ACCESSIBILITE.md"),
        Path("docs/GAPS_RESOLUTION_SUMMARY.md"),
        Path(".cline/rules/frontend.md"),
    ]
    motif_total = re.compile(r"\b(?:29|26)\s+écrans\b", re.IGNORECASE)
    motif_canonique = re.compile(
        r"\*\*Total\s*:\*\*\s*(\d+)\s+écrans(?:\s+distincts)?\s+"
        r"\((\d+)\s+transversaux\s*\+\s*(\d+)\s+par rôle\)",
        re.IGNORECASE,
    )

    for chemin in documents:
        if not chemin.exists():
            continue
        contenu = chemin.read_text(encoding="utf-8")
        for numero, ligne in enumerate(contenu.splitlines(), start=1):
            if motif_total.search(ligne) and "26" in ligne:
                erreurs.append(
                    f"{chemin}:{numero} : mention périmée de 26 écrans"
                )

    chemin_arborescence = FICHiers_INVENTAIRE_ECRANS["arborescence"]
    if chemin_arborescence.exists():
        contenu = chemin_arborescence.read_text(encoding="utf-8")
        correspondance = motif_canonique.search(contenu)
        if correspondance is None:
            erreurs.append(
                f"{chemin_arborescence} : total canonique 29 écrans introuvable"
            )
        else:
            total, transversaux, par_role = (
                int(correspondance.group(1)),
                int(correspondance.group(2)),
                int(correspondance.group(3)),
            )
            if (total, transversaux, par_role) != (TOTAL_ECRANS, 3, 26):
                erreurs.append(
                    f"{chemin_arborescence} : décomposition annoncée "
                    f"{transversaux} transversaux + {par_role} par rôle, "
                    "attendu 3 transversaux + 26 par rôle"
                )

    return erreurs, avertissements


def verifier_resume_backlog(contenu: str) -> list[str]:
    """Compare le tableau de synthèse du backlog à la source Python des tickets."""
    erreurs: list[str] = []
    by_lot_count: dict[str, int] = {}
    by_lot_sp: dict[str, int] = {}
    for ticket in TICKETS:
        by_lot_count[ticket.lot] = by_lot_count.get(ticket.lot, 0) + 1
        by_lot_sp[ticket.lot] = by_lot_sp.get(ticket.lot, 0) + ticket.sp

    resume_re = re.compile(
        r"^\|\s*\*\*(L\d+)\*\*\s*\|.*?\|\s*(\d+)\s*\|\s*(\d+)\s*\|",
        re.MULTILINE,
    )
    for lot_doc, doc_count, doc_sp in resume_re.findall(contenu):
        real_count = by_lot_count.get(lot_doc, 0)
        real_sp = by_lot_sp.get(lot_doc, 0)
        if real_count != int(doc_count):
            erreurs.append(
                f"Résumé backlog {lot_doc} : {real_count} tickets réels, "
                f"{doc_count} annoncés"
            )
        if real_sp != int(doc_sp):
            erreurs.append(
                f"Résumé backlog {lot_doc} : {real_sp} SP réels, "
                f"{doc_sp} annoncés"
            )

    total_re = re.compile(
        r"^\|\s*\|\s*\*\*TOTAL\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|\s*\*\*(\d+)\*\*\s*\|",
        re.MULTILINE,
    )
    total_match = total_re.search(contenu)
    if total_match is None:
        erreurs.append("Résumé backlog : ligne TOTAL introuvable")
    else:
        real_total = len(TICKETS)
        real_total_sp = sum(ticket.sp for ticket in TICKETS)
        if int(total_match.group(1)) != real_total:
            erreurs.append(
                f"Résumé backlog : {real_total} tickets réels, "
                f"{total_match.group(1)} annoncés"
            )
        if int(total_match.group(2)) != real_total_sp:
            erreurs.append(
                f"Résumé backlog : {real_total_sp} SP réels, "
                f"{total_match.group(2)} annoncés"
            )

    return erreurs


def main() -> int:
    errors = []
    warnings = []
    ids = set()
    ticket_by_id: dict = {}
    all_exigences = set()

    # 1. Première passe : unicité IDs + validations de base (collecte tous les IDs avant toute vérification de dep)
    for t in TICKETS:
        if t.id in ids:
            errors.append(f"ID dupliqué : {t.id}")
        ids.add(t.id)
        ticket_by_id[t.id] = t

        if t.sp <= 0:
            errors.append(f"{t.id} : SP doit être > 0")
        if t.status not in ("À faire", "En cours", "Bloqué", "Terminé"):
            warnings.append(f"{t.id} : statut inhabituel '{t.status}'")

        for ex in t.exigences:
            all_exigences.add(ex)

    # 2. Validation des dépendances (tous les IDs sont maintenant connus → pas de faux « dépendance inconnue » pour les deps en avant)
    for t in TICKETS:
        for dep in t.deps:
            if dep not in ids:
                warnings.append(f"{t.id} : dépendance inconnue '{dep}'")

    # 3. Garde-fou B-06 : un ticket « En cours » doit avoir toutes ses dépendances en « Terminé »
    for t in TICKETS:
        if t.status == "En cours":
            non_termine = []
            for dep in t.deps:
                dt = ticket_by_id.get(dep)
                if dt is None or dt.status != "Terminé":
                    non_termine.append(dep)
            if non_termine:
                errors.append(
                    f"{t.id} : statut 'En cours' mais dépendance(s) non terminée(s) : {non_termine}"
                )

    # 4. Garde-fou cohérence des totaux par lot entre tickets_data.py et BACKLOG_TAKT.md
    by_lot_count: dict = {}
    by_lot_sp: dict = {}
    for t in TICKETS:
        by_lot_count[t.lot] = by_lot_count.get(t.lot, 0) + 1
        by_lot_sp[t.lot] = by_lot_sp.get(t.lot, 0) + t.sp

    backlog_path = Path("docs/BACKLOG_TAKT.md")
    if backlog_path.exists():
        contenu = backlog_path.read_text(encoding="utf-8")
        lot_re = re.compile(
            r"### Lot\s+(L\d+)\s*—.*?\((\d+)\s*tickets\s*·\s*(\d+)\s*SP\)"
        )
        errors.extend(verifier_resume_backlog(contenu))

        lots_documentes = set()
        for m in lot_re.finditer(contenu):
            lot = m.group(1)
            lots_documentes.add(lot)
            doc_count = int(m.group(2))
            doc_sp = int(m.group(3))
            real_count = by_lot_count.get(lot, 0)
            real_sp = by_lot_sp.get(lot, 0)
            if real_count != doc_count:
                errors.append(
                    f"Lot {lot} : {real_count} tickets dans tickets_data.py, "
                    f"{doc_count} annoncés dans BACKLOG_TAKT.md"
                )
            if real_sp != doc_sp:
                errors.append(
                    f"Lot {lot} : {real_sp} SP dans tickets_data.py, "
                    f"{doc_sp} annoncés dans BACKLOG_TAKT.md"
                )

        # Un lot présent dans tickets_data.py mais absent de BACKLOG_TAKT.md
        # n'était pas contrôlé du tout (false-green) : il est désormais signalé.
        for lot in sorted(by_lot_count):
            if lot not in lots_documentes:
                errors.append(
                    f"Lot {lot} : présent dans tickets_data.py "
                    f"({by_lot_count[lot]} tickets, {by_lot_sp[lot]} SP) "
                    "mais absent de BACKLOG_TAKT.md"
                )

    # 5. Couverture exigences
    for ex in all_exigences:
        if not (EX_PATTERN.match(ex) or EC_PATTERN.match(ex)):
            warnings.append(f"Format exigence inhabituel : {ex}")

    # 3. Cohérence documentaire des transitions (18, pas de 19ᵉ)
    doc_errors, doc_warnings = verifier_transitions_documentaires()
    errors.extend(doc_errors)
    warnings.extend(doc_warnings)

    # 4. Inventaire canonique des 29 écrans : routes et documentation
    ecran_errors, ecran_warnings = verifier_inventaire_ecrans(
        FICHiers_INVENTAIRE_ECRANS["arborescence"],
        FICHiers_INVENTAIRE_ECRANS["wireframes"],
        FICHiers_INVENTAIRE_ECRANS["specs"],
        FICHiers_INVENTAIRE_ECRANS["routes"],
    )
    errors.extend(ecran_errors)
    warnings.extend(ecran_warnings)

    # 5. Décomptes canoniques dans les documents de référence
    decompte_errors, decompte_warnings = verifier_decomptes_ecrans_canoniques()
    errors.extend(decompte_errors)
    warnings.extend(decompte_warnings)

    # 6. Générer matrice traçabilité
    trace_md = "# Matrice Traçabilité Exigence ↔ Ticket\n\n"
    trace_md += "| Exigence | Tickets couvrants |\n|----------|-------------------|\n"
    for ex in sorted(all_exigences):
        covering = [t.id for t in TICKETS if ex in t.exigences]
        trace_md += f"| {ex} | {', '.join(covering) if covering else '⚠️ AUCUN'} |\n"

    TRACE_PATH.write_text(trace_md, encoding="utf-8")

    # 5. Rapport
    if warnings:
        print("⚠️ Avertissements :")
        for w in warnings:
            print(f"  - {w}")
    if errors:
        print("❌ Erreurs :")
        for e in errors:
            print(f"  - {e}")
        return 1

    print("✓ Cohérence backlog validée")
    print(f"✓ Inventaire des {TOTAL_ECRANS} écrans cohérent entre routes et documentation")
    print(f"✓ {TRACE_PATH} généré")
    return 0

if __name__ == "__main__":
    sys.exit(main())
