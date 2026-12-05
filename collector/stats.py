"""Statistici rapide din baza de date, pentru verificare.

Rulare:  python collector/stats.py [--db cale]
"""
import argparse
import sys
from datetime import date, timedelta
from pathlib import Path

import db

ACTIVE = "d.removed_at IS NULL"


def table(conn, title: str, sql: str, params=()) -> None:
    rows = conn.execute(sql, params).fetchall()
    print(f"\n== {title}")
    if not rows:
        print("   (nimic)")
        return
    headers = rows[0].keys()
    widths = [max(len(str(h)), *(len(str(r[h] if r[h] is not None else "")) for r in rows)) for h in headers]
    print("   " + "  ".join(str(h).ljust(w) for h, w in zip(headers, widths)))
    for r in rows:
        print("   " + "  ".join(str(r[h] if r[h] is not None else "").ljust(w) for h, w in zip(headers, widths)))


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", type=Path, default=db.DB_PATH)
    args = parser.parse_args()
    conn = db.connect(args.db)

    table(conn, "Sumar", f"""
        SELECT (SELECT count(*) FROM matches) AS meciuri,
               (SELECT count(DISTINCT match_id) FROM delegations d WHERE {ACTIVE}) AS meciuri_cu_delegari,
               (SELECT count(*) FROM officials) AS oficiali,
               (SELECT count(*) FROM delegations d WHERE {ACTIVE}) AS delegari,
               (SELECT count(*) FROM delegations WHERE removed_at IS NOT NULL) AS delegari_retrase""")

    table(conn, "Delegări pe competiție", f"""
        SELECT c.organization AS org, c.name AS competitie, count(DISTINCT d.match_id) AS meciuri,
               count(DISTINCT d.official_id) AS oficiali
        FROM delegations d JOIN matches m ON m.id = d.match_id JOIN competitions c ON c.id = m.competition_id
        WHERE {ACTIVE} GROUP BY c.id ORDER BY meciuri DESC LIMIT 30""")

    table(conn, "Top 15 arbitri centrali (rol 'Arbitru')", f"""
        SELECT o.last_name || ' ' || o.first_name AS arbitru, o.cja, count(*) AS meciuri,
               round(avg(m.home_yellow + m.away_yellow), 2) AS galbene_medie,
               sum(m.home_red + m.away_red) AS rosii
        FROM delegations d JOIN officials o ON o.id = d.official_id JOIN matches m ON m.id = d.match_id
        WHERE {ACTIVE} AND d.role = 'Arbitru'
        GROUP BY o.id ORDER BY meciuri DESC, arbitru LIMIT 15""")

    table(conn, "Pe CJA (comisia județeană a oficialului)", f"""
        SELECT coalesce(o.cja, '(fără CJA)') AS cja, count(DISTINCT o.id) AS oficiali, count(*) AS delegari
        FROM delegations d JOIN officials o ON o.id = d.official_id
        WHERE {ACTIVE} GROUP BY o.cja ORDER BY delegari DESC LIMIT 25""")

    today = date.today().isoformat()
    week = (date.today() + timedelta(days=7)).isoformat()
    table(conn, f"Delegări pentru meciurile {today} .. {week}", f"""
        SELECT substr(m.start_date, 1, 16) AS data, h.name AS gazde, a.name AS oaspeti,
               group_concat(d.role || ': ' || o.last_name || ' ' || o.first_name, '; ') AS brigada
        FROM matches m JOIN delegations d ON d.match_id = m.id JOIN officials o ON o.id = d.official_id
        LEFT JOIN clubs h ON h.id = m.home_club_id LEFT JOIN clubs a ON a.id = m.away_club_id
        WHERE {ACTIVE} AND m.start_date >= ? AND m.start_date < ?
        GROUP BY m.id ORDER BY m.start_date LIMIT 15""", (today, week))
    return 0


if __name__ == "__main__":
    sys.exit(main())
