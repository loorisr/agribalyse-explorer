"""Construit data/aliments.js à partir des tableurs Agribalyse 4.0 et de la table Ciqual.

Usage :
    python scripts/build_data.py CIQUAL_2025.xlsx CIQUAL_2025_alim.xml [CIQUAL_2020.xls]

Les tableurs Agribalyse (*.xlsx) sont lus dans le dossier racine du projet.
Ciqual 2025 : https://doi.org/10.5281/zenodo.17550132
"""
import json
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
KCAL_TO_MJ = 4.184 / 1000


def num(v):
    """Convertit une valeur Ciqual ('12,3', 'traces', '< 0,5', '-') en float ou None."""
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace(",", ".")
    if s in ("", "-"):
        return None
    if s == "traces":
        return 0.0
    if s.startswith("<"):
        return 0.0
    try:
        return float(s)
    except ValueError:
        return None


def norm(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def find_col(header, *patterns):
    for i, h in enumerate(header):
        h2 = re.sub(r"\s+", " ", str(h or ""))
        if all(re.search(p, h2, re.I) for p in patterns):
            return i
    raise KeyError(patterns)


def load_ciqual_table(rows):
    header = rows[0]
    c_code = find_col(header, r"^alim_code$")
    c_kcal = find_col(header, r"Energ", r"1169", r"kcal")
    c_kcal2 = find_col(header, r"Energ", r"Jones", r"kcal")
    c_prot = find_col(header, r"^Prot", r"\(g")
    c_glu = find_col(header, r"^(Carbohydrate|Glucides)", r"\(g")
    c_lip = find_col(header, r"^(Fat|Lipides)", r"\(g")
    c_fib = find_col(header, r"^(Fibres|Fibre)", r"\(g")
    c_alc = find_col(header, r"^(Alcohol|Alcool)", r"\(g")
    out = {}
    for r in rows[1:]:
        if r[c_code] in (None, ""):
            continue
        code = str(int(float(r[c_code])))
        kcal = num(r[c_kcal])
        if kcal is None:
            kcal = num(r[c_kcal2])
        est = False
        p, g, l = num(r[c_prot]), num(r[c_glu]), num(r[c_lip])
        if kcal is None and None not in (p, g, l):
            # Estimation selon les facteurs du règlement UE 1169/2011
            kcal = 4 * p + 4 * g + 9 * l + 2 * (num(r[c_fib]) or 0) + 7 * (num(r[c_alc]) or 0)
            est = True
        out[code] = {
            "kcal": kcal,
            "kcal_est": est,
            "prot": num(r[c_prot]),
            "lip": num(r[c_lip]),
            "glu": num(r[c_glu]),
        }
    return out


def main():
    ciq25_path, alim_xml = sys.argv[1], sys.argv[2]
    ciq20_path = sys.argv[3] if len(sys.argv) > 3 else None

    wb = openpyxl.load_workbook(ciq25_path, read_only=True)
    ciq25 = load_ciqual_table(list(wb.worksheets[0].iter_rows(values_only=True)))

    name_to_code = {}
    for a in ET.parse(alim_xml).getroot():
        code = (a.findtext("alim_code") or "").strip()
        fr = (a.findtext("alim_nom_fr") or "").strip()
        if code and fr:
            name_to_code.setdefault(norm(fr), code)

    ciq20 = {}
    if ciq20_path:
        import xlrd
        sh = xlrd.open_workbook(ciq20_path).sheet_by_index(0)
        ciq20 = load_ciqual_table([sh.row_values(i) for i in range(sh.nrows)])

    items = []
    stats = {"code2025": 0, "nom2025": 0, "code2020": 0, "aucun": 0}

    # --- Produits alimentaires (avec code CIQUAL) ---
    wb = openpyxl.load_workbook(ROOT / "AGB 4.0 Tableur Produits Alimentaires.xlsx", read_only=True)
    rows = list(wb["Synthese 4.0"].iter_rows(values_only=True))
    hdr_units = rows[2]
    c_co2 = 11
    c_mj = find_col(hdr_units, r"^MJ/kg")
    for r in rows[3:]:
        if not r[4]:
            continue
        code = str(r[1])
        nut, src = None, None
        if code in ciq25:
            nut, src = ciq25[code], "code2025"
        elif norm(r[4]) in name_to_code and name_to_code[norm(r[4])] in ciq25:
            nut, src = ciq25[name_to_code[norm(r[4])]], "nom2025"
        elif code in ciq20:
            nut, src = ciq20[code], "code2020"
        stats[src or "aucun"] += 1
        items.append(make_item(
            nom=r[4], source="Produits alimentaires", groupe=r[2], sous_groupe=r[3],
            co2=r[c_co2], mj=r[c_mj], nut=nut, ciqual=code,
            ciqual_src={"code2025": "2025", "nom2025": "2025", "code2020": "2020"}.get(src),
        ))

    # --- Produits agricoles (sortie ferme, sans données nutritionnelles) ---
    for fname, sheet, corr, label in [
        ("AGB 4.0 Tableur Produits Agricoles Conventionnels.xlsx", "AGB 4.0 agricole conventionnel",
         "Correspondances catégories", "Agricole conventionnel"),
        ("AGB 4.0 Tableur Produits Agricoles Biologiques.xlsx", "AGB 4.0 agricole biologique",
         "correspondances catégories", "Agricole biologique"),
    ]:
        wb = openpyxl.load_workbook(ROOT / fname, read_only=True)
        crow = list(wb[corr].iter_rows(values_only=True))
        ch = crow[0]
        c_lci = find_col(ch, r"LCI Name AGB 4\.0")
        c_fr = find_col(ch, r"Nom du Produit")
        c_type = find_col(ch, r"Type de production")
        lci_map = {r[c_lci]: r for r in crow[1:] if r[c_lci]}
        rows = list(wb[sheet].iter_rows(values_only=True))
        c_mj = find_col(rows[2], r"^MJ/kg")
        for r in rows[3:]:
            if len(r) < 6 or not r[1]:
                continue
            m = lci_map.get(r[1])
            nom = m[c_fr] if m and m[c_fr] else r[1]
            typ = m[c_type] if m else None
            stats["aucun"] += 1
            items.append(make_item(
                nom=nom, source=label, groupe="produits agricoles (sortie ferme)", sous_groupe=typ,
                co2=r[5], mj=r[c_mj], nut=None, ciqual=None, ciqual_src=None,
            ))

    out = ROOT / "data" / "aliments.js"
    out.parent.mkdir(exist_ok=True)
    keys = ["nom", "source", "groupe", "sous_groupe", "kcal", "prot", "lip", "glu",
            "co2_kg", "co2_100kcal", "eroi", "ciqual", "ciqual_src", "kcal_est"]
    payload = {"columns": keys, "rows": [[it[k] for k in keys] for it in items]}
    out.write_text("window.ALIMENTS = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print(f"{len(items)} aliments -> {out}")
    print(stats)


def r3(x, nd=3):
    return None if x is None else round(x, nd)


def make_item(nom, source, groupe, sous_groupe, co2, mj, nut, ciqual, ciqual_src):
    co2 = float(co2) if co2 is not None else None
    mj = float(mj) if mj is not None else None
    kcal = nut["kcal"] if nut else None
    co2_100kcal = eroi = None
    if kcal and co2 is not None:
        # kg CO2e/kg -> g CO2e pour 100 kcal : co2 * 1000 g / (kcal/100g * 10) * 100
        co2_100kcal = co2 * 10000 / kcal
    if kcal and mj:
        # EROI = énergie alimentaire (MJ/kg) / énergie non renouvelable consommée (MJ/kg)
        eroi = (kcal * 10 * KCAL_TO_MJ) / mj
    return {
        "nom": str(nom).strip(),
        "source": source,
        "groupe": groupe,
        "sous_groupe": sous_groupe,
        "kcal": r3(kcal, 1),
        "prot": r3(nut["prot"], 2) if nut else None,
        "lip": r3(nut["lip"], 2) if nut else None,
        "glu": r3(nut["glu"], 2) if nut else None,
        "co2_kg": r3(co2, 3),
        "co2_100kcal": r3(co2_100kcal, 1),
        "eroi": r3(eroi, 3),
        "ciqual": ciqual,
        "ciqual_src": ciqual_src,
        "kcal_est": 1 if nut and nut["kcal_est"] else 0,
    }


if __name__ == "__main__":
    main()
