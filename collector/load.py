"""Reîncarcă în SQLite răspunsuri deja descărcate (din data/raw/<rulare>/ sau samples/), fără rețea.

Rulare:
  python collector/load.py samples
  python collector/load.py data/raw/*          # reconstruiește baza din toată arhiva, în ordine
  python collector/load.py samples --db .scratch/test.db
"""
import argparse
import sys
from datetime import datetime
from pathlib import Path

import db
from api import LIST_ENDPOINTS


def load_dir(conn, directory: Path) -> tuple[int, int]:
    files = sorted(p for p in directory.iterdir() if p.name.endswith((".json", ".json.gz")))
    lists = {p.name.split(".")[0]: db.read_json(p) for p in files if p.name.split(".")[0] in LIST_ENDPOINTS}
    db.load_lists(conn, lists)
    total_matches = total_delegations = 0
    for path in files:
        if path.name.startswith("GetMatches_"):
            seen_at = datetime.fromtimestamp(path.stat().st_mtime).replace(microsecond=0).isoformat()
            resp = db.read_json(path) or {}
            matches, delegations = db.load_matches(conn, resp, seen_at)
            series_id = resp.get("seriesId") or path.name.split(".")[0].removeprefix("GetMatches_")
            db.record_fetch(conn, series_id, seen_at)  # pentru rularea incrementală
            total_matches += matches
            total_delegations += delegations
    conn.commit()
    return total_matches, total_delegations


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("dirs", nargs="+", type=Path)
    parser.add_argument("--db", type=Path, default=db.DB_PATH)
    args = parser.parse_args()

    conn = db.connect(args.db)
    for directory in sorted(args.dirs):
        matches, delegations = load_dir(conn, directory)
        print(f"{directory}: {matches} meciuri, {delegations} delegări")
    return 0


if __name__ == "__main__":
    sys.exit(main())
