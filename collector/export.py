"""Exportă baza de date într-un fișier JS compact pentru site-ul static (site/data.js).

Rulare:  python collector/export.py
Apoi deschide site/index.html în browser (funcționează direct din fișier, fără server).
"""
import json
import re
import sys
from collections import Counter
from datetime import datetime

import db

OUT = db.ROOT / "site" / "data.js"


def slugify(*parts) -> str:
    return "-".join(db.normalize(p).lower().replace(" ", "-") for p in parts if p)


def league_category(org, name, gender_id, age_group_id) -> str:
    """liga1 / liga2 / liga3 / cupa (seniori masculin național), feminin, juniori, judetean."""
    if (org or "").startswith(("AJF", "AMF")):
        return "judetean"
    if age_group_id != 1:  # 1 = seniori; restul sunt grupe de vârstă (U19, tineret, U17...)
        return "juniori"
    if gender_id == 2:
        return "feminin"
    n = db.normalize(name)
    if "CUPA" in n:  # Cupa României, SuperCupa României
        return "cupa"
    if "LIGA 3" in n:
        return "liga3"
    if "LIGA 2" in n:
        return "liga2"
    if org == "LPF" or "SUPERLIGA" in n:
        return "liga1"
    return "alte"


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    conn = db.connect()

    # Județe: numele CJA (ex. "Bistrița-Năsăud") sunt forma de afișare; restul se potrivesc după normalizare.
    county_names = {}
    for (cja,) in conn.execute("SELECT DISTINCT cja FROM officials WHERE cja IS NOT NULL"):
        county_names[db.normalize(cja)] = cja
    for (name,) in conn.execute("SELECT name FROM counties"):
        county_names.setdefault(db.normalize(name), name.title())
    counties = sorted(set(county_names.values()), key=db.normalize)
    county_idx = {db.normalize(n): i for i, n in enumerate(counties)}
    siruta_county = {s: county_idx.get(db.normalize(n), -1) for s, n in conn.execute("SELECT siruta, name FROM counties")}

    def county_of(name) -> int:
        return county_idx.get(db.normalize(name), -1) if name else -1

    season = conn.execute("SELECT name FROM seasons WHERE is_current = 1").fetchone()

    match_rows = conn.execute("""
        SELECT m.* FROM matches m
        WHERE EXISTS (SELECT 1 FROM delegations d WHERE d.match_id = m.id)
        ORDER BY m.start_date""").fetchall()
    match_idx = {m["id"]: i for i, m in enumerate(match_rows)}
    # Cheie scurtă pentru adresa paginii de meci; la coliziune de prefix rămâne ID-ul întreg.
    prefixes = Counter(m["id"][:8] for m in match_rows)
    match_key = {m["id"]: m["id"][:8] if prefixes[m["id"][:8]] == 1 else m["id"] for m in match_rows}

    series_names = dict(conn.execute("SELECT id, name FROM series").fetchall())
    series_list, series_idx = [], {}

    def series_of(series_id) -> int:
        name = re.sub(r"^Serie\b", "Seria", (series_names.get(series_id) or "").strip())
        if not name:
            return -1
        if name not in series_idx:
            series_idx[name] = len(series_list)
            series_list.append(name)
        return series_idx[name]

    comp_ids = sorted({m["competition_id"] for m in match_rows})
    comp_idx = {cid: i for i, cid in enumerate(comp_ids)}
    comp_info = {r["id"]: r for r in conn.execute(
        "SELECT id, name, organization, category_id, age_group_id FROM competitions")}
    with_cards = {r[0] for r in conn.execute(
        "SELECT DISTINCT competition_id FROM matches WHERE home_yellow + away_yellow + home_red + away_red > 0")}

    club_ids = sorted({c for m in match_rows for c in (m["home_club_id"], m["away_club_id"]) if c})
    club_idx = {cid: i for i, cid in enumerate(club_ids)}
    club_names = dict(conn.execute("SELECT id, name FROM clubs").fetchall())

    officials = conn.execute("SELECT * FROM officials ORDER BY id").fetchall()
    official_idx, slugs, official_out = {}, set(), []
    for o in officials:
        slug = slugify(o["last_name"], o["first_name"], o["cja"] or "")
        base, n = slug, 2
        while slug in slugs:
            slug, n = f"{base}-{n}", n + 1
        slugs.add(slug)
        official_idx[o["id"]] = len(official_out)
        county = county_of(o["cja"]) if o["cja"] else siruta_county.get(o["county_siruta"], -1)
        official_out.append([slug, o["last_name"], o["first_name"], o["cja"], county, o["town"]])

    roles = [r[0] for r in conn.execute("SELECT DISTINCT role FROM delegations ORDER BY role")]
    role_idx = {r: i for i, r in enumerate(roles)}

    # Prima publicare a brigăzii = prima observare a oricărui oficial delegat la meci.
    published = dict(conn.execute("SELECT match_id, min(first_seen) FROM delegations GROUP BY match_id").fetchall())
    delegations, removed = [], []
    for d in conn.execute("SELECT * FROM delegations ORDER BY match_id, ord"):
        if d["match_id"] not in match_idx:
            continue
        row = [match_idx[d["match_id"]], official_idx[d["official_id"]], role_idx[d["role"]]]
        if d["removed_at"]:
            removed.append(row + [d["first_seen"], d["removed_at"]])
        else:
            if d["first_seen"] and d["first_seen"] > (published.get(d["match_id"]) or d["first_seen"]):
                row.append(d["first_seen"])
            delegations.append(row)

    data = {
        "generatedAt": datetime.now().replace(microsecond=0).isoformat(),
        # Ultima descărcare din API; exportul poate fi refăcut mai târziu, fără date noi.
        "dataAt": (conn.execute("SELECT max(fetched_at) FROM series_sync").fetchone()[0]
                   or conn.execute("SELECT max(updated_at) FROM matches").fetchone()[0] or "")[:19],
        "season": season["name"] if season else "",
        "counties": counties,
        "roles": roles,
        # [nume, organizator, are cartonașe înregistrate, categorie ligă]
        "competitions": [[
            comp_info[c]["name"], comp_info[c]["organization"], int(c in with_cards),
            league_category(comp_info[c]["organization"], comp_info[c]["name"],
                            comp_info[c]["category_id"], comp_info[c]["age_group_id"]),
        ] for c in comp_ids],
        "clubs": [club_names.get(c, "?") for c in club_ids],
        "series": series_list,
        "officials": official_out,
        # [data, competiție, gazde, oaspeți, goluri gazde, goluri oaspeți, status, județ stadion, etapă,
        #  galbene gazde, galbene oaspeți, roșii gazde, roșii oaspeți, stadion, localitate, cheie, serie]
        "matches": [[
            (m["start_date"] or "")[:16], comp_idx[m["competition_id"]],
            club_idx.get(m["home_club_id"], -1), club_idx.get(m["away_club_id"], -1),
            m["home_goals"], m["away_goals"], m["status_id"], county_of(m["stadium_county"]), m["round_order"],
            m["home_yellow"], m["away_yellow"], m["home_red"], m["away_red"], m["stadium"], m["stadium_town"],
            match_key[m["id"]], series_of(m["series_id"]),
        ] for m in match_rows],
        # [meci, oficial, rol] + data primei observări, doar dacă a apărut după publicarea brigăzii
        "delegations": delegations,
        "removed": removed,
    }
    OUT.parent.mkdir(exist_ok=True)
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    OUT.write_text(f"window.HLF_DATA = {payload};\n", encoding="utf-8")
    print(f"{OUT.relative_to(db.ROOT)}: {len(match_rows)} meciuri, {len(delegations)} delegări, "
          f"{len(official_out)} oficiali, {len(payload) / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
