"""Colector: descarcă listele și meciurile cu delegări, arhivează răspunsurile brute și le încarcă în SQLite.

Rulare:
  python collector/crawl.py              # incremental: doar seriile în care s-a putut schimba ceva
  python collector/crawl.py --dry-run    # arată ce ar descărca și de ce, fără să descarce meciurile
  python collector/crawl.py --full       # toate seriile din sezonul curent (~480 apeluri, ~25 min)
  python collector/crawl.py --full --season 10   # alt sezon (id din tabela seasons)

Modul incremental (implicit) cere o serie doar dacă:
  - nu a mai fost descărcată niciodată;
  - are meciuri în următoarele --ahead zile (delegările apar cu câteva zile înainte și se pot schimba);
  - are meciuri jucate de la ultima ei descărcare: o singură dată, după --settle zile, când scorul,
    cartonașele și brigada finală sunt completate.
Seriile cu meciurile deja încheiate și descărcate după aceea nu se mai cer: delegările trecute nu se schimbă.

Seriile descărcate în ultima oră se sar: dacă rularea se oprește, o pornești din nou și continuă
de unde a rămas (--resume-hours N schimbă fereastra, --no-resume ia tot ce e selectat).
Token-ul se obține automat (vezi auth.py). Răspunsurile brute ajung în data/raw/<data-ora>/,
baza de date în data/referees.db.
"""
import argparse
import gzip
import json
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta

import db
import export
from api import LIST_ENDPOINTS, ROOT, ApiError, Client

RAW_DIR = ROOT / "data" / "raw"
AHEAD_DAYS = 3  # delegările apar de obicei cu 1-2 zile înainte (măsurat pe datele din 6 nov 2026)
SETTLE_DAYS = 2
RESUME_HOURS = 1
NO_MATCHES = "No matches found"  # răspunsul API pentru o serie fără meciuri

NEW, UPCOMING, PLAYED = "serie nouă", "meciuri în zilele următoare", "meciuri jucate de la ultima descărcare"


def archive(run_dir, name: str, data) -> None:
    run_dir.mkdir(parents=True, exist_ok=True)
    with gzip.open(run_dir / f"{name}.json.gz", "wt", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False)


def season_series(lists: dict, season_id: int) -> dict[str, tuple[str, str]]:
    """seriesId -> (competitionId, stageId) pentru toate seriile sezonului."""
    competitions = {c["competitionId"] for c in lists["GetCompetitions"] if c.get("seasonId") == season_id}
    stages = {s["stageId"]: s["competitionId"] for s in lists["GetCompetitionStages"]
              if s.get("competitionId") in competitions}
    return {s["seriesId"]: (stages[s["stageId"]], s["stageId"])
            for s in lists["GetCompetitionStageSeries"] if s.get("stageId") in stages}


def parse_date(value) -> datetime | None:
    try:
        return datetime.fromisoformat(str(value)[:19])
    except ValueError:
        return None


def plan_incremental(conn, lists: dict, series: dict, season_id: int, now: datetime,
                     ahead_days: float, settle_days: float) -> dict[str, str]:
    """seriesId -> motiv, pentru seriile în care s-a putut schimba ceva de la ultima descărcare."""
    last_fetch = {sid: parse_date(at) for sid, at in conn.execute("SELECT series_id, fetched_at FROM series_sync")}

    # Datele meciurilor (din bază) și ale etapelor (din listă, prinde și etapele noi, încă fără meciuri în bază).
    dates = defaultdict(set)
    for sid, start in conn.execute("SELECT series_id, start_date FROM matches WHERE start_date IS NOT NULL"):
        if sid in series and (d := parse_date(start)):
            dates[sid].add(d)
    for t in lists["GetCompetitionStageSeriesTourRounds"]:
        if t.get("seasonId") == season_id and t.get("seriesId") in series and (d := parse_date(t.get("startDate"))):
            dates[t["seriesId"]].add(d)

    horizon = now + timedelta(days=ahead_days)
    settle = timedelta(days=settle_days)
    plan = {}
    for sid in series:
        fetched = last_fetch.get(sid)
        if fetched is None:
            plan[sid] = NEW
            continue
        if any(now < d <= horizon for d in dates[sid]):
            plan[sid] = UPCOMING
            continue
        # Meciuri jucate după ultima descărcare, care au avut timp să fie completate.
        settled = [d for d in dates[sid] if fetched < d + settle <= now]
        # Dacă alt meci din serie e încă proaspăt (ex. sâmbătă gata, duminică nu), așteptăm o zi ca să-i luăm
        # pe toți cu o singură cerere; dar nu mai mult de încă o perioadă `settle`.
        still_settling = any(now - settle < d <= now for d in dates[sid])
        if settled and (not still_settling or min(settled) + 2 * settle <= now):
            plan[sid] = PLAYED
    return plan


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--full", action="store_true", help="toate seriile sezonului, nu doar cele schimbate")
    parser.add_argument("--dry-run", action="store_true", help="doar arată ce s-ar descărca")
    parser.add_argument("--season", type=int, help="id sezon (implicit: sezonul curent)")
    parser.add_argument("--ahead", type=float, default=AHEAD_DAYS,
                        help=f"cere seriile cu meciuri în următoarele N zile (implicit {AHEAD_DAYS})")
    parser.add_argument("--settle", type=float, default=SETTLE_DAYS,
                        help=f"meciurile jucate se recer o dată, la N zile după start (implicit {SETTLE_DAYS})")
    parser.add_argument("--no-resume", action="store_true", help="nu sări seriile descărcate recent")
    parser.add_argument("--resume-hours", type=float, default=RESUME_HOURS,
                        help=f"sari seriile descărcate în ultimele N ore (implicit {RESUME_HOURS})")
    args = parser.parse_args()

    started = datetime.now().replace(microsecond=0)
    seen_at = started.isoformat()
    run_dir = RAW_DIR / started.strftime("%Y-%m-%dT%H%M%S")

    try:
        client = Client()
        lists = {}
        for endpoint, payload in LIST_ENDPOINTS.items():
            lists[endpoint] = client.post(endpoint, payload) or []
            if not args.dry_run:
                archive(run_dir, endpoint, lists[endpoint])
    except ApiError as exc:
        print(f"Eroare la liste: {exc}")
        return 1

    season_id = args.season or next(s["competitionsSeasonId"] for s in lists["GetSeasons"] if s.get("isCurrent"))
    series = season_series(lists, season_id)

    conn = db.connect()
    if seeded := db.seed_series_sync(conn, RAW_DIR):
        print(f"Prima rulare incrementală: am dedus din arhivă ultima descărcare pentru {seeded} serii.")
    if not args.dry_run:
        db.load_lists(conn, lists)
    conn.commit()

    if args.full:
        plan = dict.fromkeys(series, "complet")
    else:
        plan = plan_incremental(conn, lists, series, season_id, started, args.ahead, args.settle)
    if not args.no_resume:
        cutoff = (started - timedelta(hours=args.resume_hours)).isoformat()
        recent = {sid for (sid,) in conn.execute("SELECT series_id FROM series_sync WHERE fetched_at >= ?", (cutoff,))}
        resumed = [sid for sid in plan if sid in recent]
        for sid in resumed:
            del plan[sid]
    else:
        resumed = []

    mode = "complet" if args.full else f"incremental (+{args.ahead:g} zile înainte, {args.settle:g} zile după meci)"
    print(f"Sezon {season_id}, mod {mode}: {len(plan)} din {len(series)} serii de descărcat")
    if not args.full:
        for reason, count in Counter(plan.values()).most_common():
            print(f"  {count:4d}  {reason}")
        print(f"  {len(series) - len(plan) - len(resumed):4d}  neschimbate, sărite")
    if resumed:
        print(f"  {len(resumed):4d}  sărite, descărcate deja în ultimele {args.resume_hours:g} ore")
    if args.dry_run:
        return 0

    targets = sorted(plan)
    total_matches = total_delegations = failures = 0
    for i, series_id in enumerate(targets, 1):
        competition_id, stage_id = series[series_id]
        payload = {"SeasonId": season_id, "CompetitionId": competition_id, "StageId": stage_id, "SeriesId": series_id}
        fetched_at = datetime.now().isoformat(timespec="seconds")
        try:
            resp = client.post("GetMatches", payload) or {}
        except ApiError as exc:
            if exc.errors == [NO_MATCHES]:
                resp = {}
            elif exc.status == 401:
                print(f"  [{i}/{len(targets)}] {exc}\nToken respins chiar și după reînnoire: oprit. Progresul e salvat.")
                break
            elif exc.retryable:
                print(f"  [{i}/{len(targets)}] {exc}\nServerul refuză în continuare conexiunile: oprit. "
                      "Progresul e salvat; rulează din nou mai târziu și continuă de unde a rămas.")
                break
            else:
                print(f"  [{i}/{len(targets)}] {exc}")
                failures += 1
                continue
        archive(run_dir, f"GetMatches_{series_id}", resp)
        matches, delegations = db.load_matches(conn, resp, seen_at)
        db.record_fetch(conn, series_id, fetched_at)
        conn.commit()
        total_matches += matches
        total_delegations += delegations
        if i % 20 == 0 or i == len(targets):
            print(f"  [{i}/{len(targets)}] meciuri: {total_matches}, delegări: {total_delegations}")

    where = f" Arhivă: {run_dir.relative_to(ROOT)}" if run_dir.exists() else ""
    print(f"Gata: {total_matches} meciuri, {total_delegations} delegări, {failures} erori.{where}")
    export.main()  # actualizează site/data.js
    return 0


if __name__ == "__main__":
    sys.exit(main())
