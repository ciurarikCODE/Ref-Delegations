"""Schema SQLite și încărcarea răspunsurilor API în tabele normalizate."""
import gzip
import json
import re
import sqlite3
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "referees.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS seasons (
    id INTEGER PRIMARY KEY, name TEXT, start_date TEXT, end_date TEXT, is_current INTEGER
);
CREATE TABLE IF NOT EXISTS counties (
    siruta INTEGER PRIMARY KEY, name TEXT, iso_code TEXT
);
CREATE TABLE IF NOT EXISTS competitions (
    id TEXT PRIMARY KEY, season_id INTEGER, name TEXT, organization TEXT,
    category_id INTEGER, age_group_id INTEGER
);
CREATE TABLE IF NOT EXISTS stages (id TEXT PRIMARY KEY, competition_id TEXT, name TEXT);
CREATE TABLE IF NOT EXISTS series (id TEXT PRIMARY KEY, stage_id TEXT, name TEXT);
CREATE TABLE IF NOT EXISTS tour_rounds (
    id TEXT PRIMARY KEY, series_id TEXT, stage_id TEXT, competition_id TEXT, season_id INTEGER,
    round_order INTEGER, start_date TEXT
);
CREATE TABLE IF NOT EXISTS clubs (id TEXT PRIMARY KEY, name TEXT);
CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY, season_id INTEGER, competition_id TEXT, stage_id TEXT, series_id TEXT,
    tour_round_id TEXT, round_order INTEGER, start_date TEXT, status_id INTEGER,
    home_club_id TEXT, away_club_id TEXT, home_goals INTEGER, away_goals INTEGER,
    home_yellow INTEGER, away_yellow INTEGER, home_red INTEGER, away_red INTEGER,
    stadium TEXT, stadium_town TEXT, stadium_county TEXT, updated_at TEXT
);
-- Arbitrii nu au ID în API: identitatea = nume + CJA (sau județul, dacă CJA lipsește).
CREATE TABLE IF NOT EXISTS officials (
    id INTEGER PRIMARY KEY, identity_key TEXT UNIQUE, last_name TEXT, first_name TEXT,
    cja TEXT, town TEXT, county_siruta INTEGER
);
-- first_seen / last_seen / removed_at permit urmărirea delegărilor schimbate după publicare.
CREATE TABLE IF NOT EXISTS delegations (
    match_id TEXT, official_id INTEGER, role TEXT, ord INTEGER,
    first_seen TEXT, last_seen TEXT, removed_at TEXT,
    PRIMARY KEY (match_id, official_id, role)
);
-- Ultima descărcare reușită a fiecărei serii: rularea incrementală cere doar seriile în care s-a putut schimba ceva.
CREATE TABLE IF NOT EXISTS series_sync (series_id TEXT PRIMARY KEY, fetched_at TEXT);
CREATE INDEX IF NOT EXISTS ix_matches_date ON matches(start_date);
CREATE INDEX IF NOT EXISTS ix_delegations_official ON delegations(official_id);
"""


def connect(path: Path = DB_PATH) -> sqlite3.Connection:
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    return conn


def read_json(path: Path):
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8") as fh:
        return json.load(fh)


def normalize(text) -> str:
    """Fără diacritice (ş/ș, ţ/ț), majuscule, doar litere și cifre."""
    ascii_text = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Z0-9]+", " ", ascii_text.upper()).strip()


def identity_key(last_name, first_name, cja, county_siruta) -> str:
    place = normalize(cja) if cja else f"JUD {county_siruta or '?'}"
    return f"{normalize(last_name)}|{normalize(first_name)}|{place}"


def load_lists(conn: sqlite3.Connection, lists: dict) -> None:
    rows = {
        "seasons": [
            (s["competitionsSeasonId"], f"20{s['startYear']}-20{s['endYear']}",
             s.get("startDate"), s.get("endDate"), int(bool(s.get("isCurrent"))))
            for s in lists.get("GetSeasons") or []
        ],
        "counties": [
            (c["siruta"], c.get("denloc"), c.get("isO_CODE")) for c in lists.get("GetCounties") or []
        ],
        "competitions": [
            (c["competitionId"], c.get("seasonId"), (c.get("name") or "").strip(),
             c.get("organizationAbbreviation"), c.get("sysCompetitionCategoryId"), c.get("ageGroupId"))
            for c in lists.get("GetCompetitions") or []
        ],
        "stages": [
            (s["stageId"], s.get("competitionId"), (s.get("name") or "").strip())
            for s in lists.get("GetCompetitionStages") or []
        ],
        "series": [
            (s["seriesId"], s.get("stageId"), (s.get("name") or "").strip())
            for s in lists.get("GetCompetitionStageSeries") or []
        ],
        "tour_rounds": [
            (t["tourRoundId"], t.get("seriesId"), t.get("stageId"), t.get("competitionId"),
             t.get("seasonId"), t.get("orderdisplay"), t.get("startDate"))
            for t in lists.get("GetCompetitionStageSeriesTourRounds") or []
        ],
    }
    for table, values in rows.items():
        if values:
            marks = ",".join("?" * len(values[0]))
            conn.executemany(f"INSERT OR REPLACE INTO {table} VALUES ({marks})", values)


def record_fetch(conn: sqlite3.Connection, series_id: str, fetched_at: str) -> None:
    conn.execute(
        """INSERT INTO series_sync VALUES (?, ?) ON CONFLICT(series_id) DO UPDATE
           SET fetched_at = max(fetched_at, excluded.fetched_at)""",
        (series_id, fetched_at),
    )


def seed_series_sync(conn: sqlite3.Connection, raw_dir: Path) -> int:
    """La prima rulare cu series_sync: deduce ultima descărcare din arhiva brută și din meciuri."""
    if conn.execute("SELECT 1 FROM series_sync LIMIT 1").fetchone():
        return 0
    for path in raw_dir.glob("*/GetMatches_*.json.gz"):
        series_id = path.name.removeprefix("GetMatches_").removesuffix(".json.gz")
        record_fetch(conn, series_id, datetime.fromtimestamp(path.stat().st_mtime).isoformat(timespec="seconds"))
    conn.execute("""INSERT OR IGNORE INTO series_sync
                    SELECT series_id, max(updated_at) FROM matches WHERE series_id IS NOT NULL GROUP BY series_id""")
    return conn.execute("SELECT count(*) FROM series_sync").fetchone()[0]


def flatten_matches(raw) -> list[dict]:
    out = []
    for item in raw or []:
        if isinstance(item, dict) and isinstance(item.get("list"), list):
            out.extend(item["list"])
        elif isinstance(item, dict):
            out.append(item)
    return out


def load_matches(conn: sqlite3.Connection, resp: dict, seen_at: str) -> tuple[int, int]:
    """Încarcă un răspuns GetMatches. Întoarce (nr. meciuri, nr. delegări)."""
    matches = flatten_matches(resp.get("matches"))

    cards = Counter()
    for kind, key in (("yellow", "yellowCards"), ("red", "redCards")):
        for card in resp.get(key) or []:
            cards[(card.get("matchId"), card.get("clubId"), kind)] += 1

    delegates_by_match = defaultdict(list)
    for d in resp.get("delegates") or []:
        delegates_by_match[d.get("matchId")].append(d)
    for m in matches:
        for d in m.get("delegates") or []:
            delegates_by_match[m["matchId"]].append(d)

    for m in matches:
        home, away = m.get("homeClub") or {}, m.get("awayClub") or {}
        stadium = m.get("stadium") or {}
        for club in (home, away):
            if club.get("clubId"):
                conn.execute("INSERT OR REPLACE INTO clubs VALUES (?, ?)", (club["clubId"], club.get("name")))
        mid, hid, aid = m["matchId"], home.get("clubId"), away.get("clubId")
        conn.execute(
            "INSERT OR REPLACE INTO matches VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                mid, resp.get("seasonId"), resp.get("competitionId"), resp.get("stageId"),
                resp.get("seriesId"), m.get("tourRoundId"), m.get("tourRoundOrderDisplay"),
                m.get("startDate"), m.get("sysCompetitionMatchStatusId"), hid, aid,
                m.get("homeGoals"), m.get("awayGoals"),
                cards[(mid, hid, "yellow")], cards[(mid, aid, "yellow")],
                cards[(mid, hid, "red")], cards[(mid, aid, "red")],
                stadium.get("name"), stadium.get("town"), stadium.get("county"), seen_at,
            ),
        )

    for match_id, delegates in delegates_by_match.items():
        sync_delegations(conn, match_id, delegates, seen_at)
    return len(matches), sum(len(v) for v in delegates_by_match.values())


def upsert_official(conn: sqlite3.Connection, d: dict) -> int:
    last = (d.get("delegateLastName") or "").strip()
    first = (d.get("delegateFirstName") or "").strip()
    cja = (d.get("townCJA") or "").strip() or None
    siruta = d.get("countyid") or None
    key = identity_key(last, first, cja, siruta)

    row = conn.execute("SELECT id, cja FROM officials WHERE identity_key = ?", (key,)).fetchone()
    if row is None and siruta:
        # Aceeași persoană apare uneori fără CJA (ex. ca delegat de joc): o legăm după nume + județ.
        # Fără CJA -> orice înregistrare cu același nume și județ; cu CJA -> doar una care încă nu avea CJA.
        row = conn.execute(
            """SELECT id, cja FROM officials
               WHERE identity_key LIKE ? AND county_siruta = ? AND (? IS NULL OR cja IS NULL)
               ORDER BY cja IS NULL LIMIT 1""",
            (f"{normalize(last)}|{normalize(first)}|%", siruta, cja),
        ).fetchone()

    if row is None:
        cur = conn.execute(
            "INSERT INTO officials (identity_key, last_name, first_name, cja, town, county_siruta) VALUES (?,?,?,?,?,?)",
            (key, last, first, cja, d.get("town"), siruta),
        )
        return cur.lastrowid
    if cja and row["cja"] is None:
        conn.execute("UPDATE officials SET identity_key = ?, cja = ? WHERE id = ?", (key, cja, row["id"]))
    conn.execute(
        """UPDATE officials SET last_name = ?, first_name = ?,
             town = coalesce(?, town), county_siruta = coalesce(?, county_siruta) WHERE id = ?""",
        (last, first, d.get("town"), siruta, row["id"]),
    )
    return row["id"]


def sync_delegations(conn: sqlite3.Connection, match_id: str, delegates: list[dict], seen_at: str) -> None:
    """Actualizează brigada unui meci; cine nu mai apare primește removed_at."""
    current = set()
    for d in delegates:
        official_id = upsert_official(conn, d)
        role = (d.get("delegateType") or "").strip()
        current.add((official_id, role))
        conn.execute(
            """INSERT INTO delegations (match_id, official_id, role, ord, first_seen, last_seen)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(match_id, official_id, role) DO UPDATE SET
                 ord = excluded.ord,
                 first_seen = min(first_seen, excluded.first_seen),
                 last_seen = max(last_seen, excluded.last_seen),
                 removed_at = NULL""",
            (match_id, official_id, role, d.get("ord"), seen_at, seen_at),
        )
    active = conn.execute(
        "SELECT official_id, role FROM delegations WHERE match_id = ? AND removed_at IS NULL", (match_id,)
    ).fetchall()
    for official_id, role in active:
        if (official_id, role) not in current:
            conn.execute(
                "UPDATE delegations SET removed_at = ? WHERE match_id = ? AND official_id = ? AND role = ?",
                (seen_at, match_id, official_id, role),
            )
