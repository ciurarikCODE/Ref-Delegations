"""Sondaj: descarcă listele de filtre și câteva GetMatches, apoi afișează structura datelor.

Rulare:  python collector/probe.py
Face ~10 apeluri, cu pauză de 1 s între ele. Răspunsurile se salvează în samples/.
"""
import json
import sys
from collections import Counter
from datetime import date

from api import ApiError, Client, save_sample

# Exact ce încarcă pagina /arbitri/delegari la deschidere.
LISTS = {
    "GetCounties": {},
    "GetSeasons": {},
    "GetCompetitions": {"SportsCategoryId": 1},
    "GetCompetitionStages": {},
    "GetCompetitionStageSeries": {},
    "GetCompetitionStageSeriesTourRounds": {},
}

ID_KEYS_MATCH = ("matchId", "MatchId", "competitionMatchId", "CompetitionMatchId")


def first(obj, *keys):
    for key in keys:
        if isinstance(obj, dict) and obj.get(key) is not None:
            return obj[key]
    return None


def same(a, b) -> bool:
    return a is not None and b is not None and str(a) == str(b)


def flatten_stages(raw):
    out = []
    for item in raw or []:
        nested = item.get("competitionStages") if isinstance(item, dict) else None
        if isinstance(nested, list):
            for stage in nested:
                out.append({**stage, "competitionId": stage.get("competitionId", item.get("competitionId"))})
        else:
            out.append(item)
    return out


def flatten_matches(raw):
    out = []
    for item in raw or []:
        if isinstance(item, dict) and isinstance(item.get("list"), list):
            out.extend(item["list"])
        else:
            out.append(item)
    return out


def describe(name, data):
    if isinstance(data, list):
        print(f"\n== {name}: {len(data)} elemente")
        sample = data[0] if data else None
    else:
        print(f"\n== {name}: {type(data).__name__}")
        sample = data
    if isinstance(sample, dict):
        print("   chei:", ", ".join(sample.keys()))
        print("   exemplu:", json.dumps(sample, ensure_ascii=False)[:400])


def pick_series(data, season_id, how_many):
    """Alege primele serii din sezon, câte una per competiție, cu id-urile cerute de GetMatches."""
    competitions = [c for c in data["GetCompetitions"] or [] if same(c.get("seasonId"), season_id)]
    stages = flatten_stages(data["GetCompetitionStages"])
    series = data["GetCompetitionStageSeries"] or []
    picks = []
    for comp in competitions:
        comp_id = comp.get("competitionId")
        for stage in (s for s in stages if same(s.get("competitionId"), comp_id)):
            stage_id = first(stage, "stageId", "competitionStageId")
            ser = next((s for s in series if same(first(s, "stageId", "competitionStageId"), stage_id)), None)
            if ser:
                series_id = first(ser, "seriesId", "competitionStageSeriesId", "id")
                picks.append({
                    "label": f"{comp.get('name')} / {first(stage, 'name', 'stageName')} / {first(ser, 'name', 'seriesName')}",
                    "payload": {"SeasonId": season_id, "CompetitionId": comp_id, "StageId": stage_id, "SeriesId": series_id},
                })
                break
        if len(picks) >= how_many:
            break
    return competitions, picks


def summarize_matches(label, resp):
    resp = resp if isinstance(resp, dict) else {}
    matches = flatten_matches(resp.get("matches"))
    delegates = resp.get("delegates") or []
    embedded = sum(len(m.get("delegates") or []) for m in matches if isinstance(m, dict))
    today = date.today().isoformat()

    print(f"\n== GetMatches: {label}")
    print(f"   chei răspuns: {', '.join(resp.keys())}")
    print(f"   meciuri: {len(matches)} | delegări (listă separată): {len(delegates)} | delegări în meciuri: {embedded}")
    if matches:
        dates = sorted(str(m.get("startDate") or "")[:10] for m in matches if m.get("startDate"))
        if dates:
            print(f"   interval: {dates[0]} -> {dates[-1]}")
        print("   chei meci:", ", ".join(matches[0].keys()))
    if delegates:
        print("   chei delegare:", ", ".join(delegates[0].keys()))
        print("   roluri:", dict(Counter(d.get("delegateType") for d in delegates)))
        with_delegates = {str(first(d, *ID_KEYS_MATCH)) for d in delegates}
        past = [m for m in matches if str(m.get("startDate") or "")[:10] < today]
        past_with = [m for m in past if str(first(m, *ID_KEYS_MATCH)) in with_delegates]
        print(f"   meciuri trecute: {len(past)}, dintre care cu delegări: {len(past_with)}")


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        client = Client()
        data = {}
        for endpoint, payload in LISTS.items():
            data[endpoint] = client.post(endpoint, payload)
            save_sample(endpoint, data[endpoint])
            describe(endpoint, data[endpoint])

        seasons = sorted(data["GetSeasons"], key=lambda s: s["startDate"], reverse=True)
        current = next(s for s in seasons if s.get("isCurrent"))
        idx = seasons.index(current)
        targets = [(current, 2)]
        if idx + 1 < len(seasons):
            targets.append((seasons[idx + 1], 1))  # sezonul trecut
        if idx + 8 < len(seasons):
            targets.append((seasons[idx + 8], 1))  # acum ~8 ani: cât de vechi e istoricul?

        for season, how_many in targets:
            season_id = season["competitionsSeasonId"]
            name = f"20{season['startYear']}-20{season['endYear']}"
            competitions, picks = pick_series(data, season_id, how_many)
            print(f"\n## Sezon {name} (id {season_id}): {len(competitions)} competiții")
            for comp in competitions[:60]:
                print(f"   - {comp.get('competitionId')}: {comp.get('name')}")
            if not picks:
                print("   (nu am găsit serii pentru acest sezon; verific structura din samples/)")
            for pick in picks:
                p = pick["payload"]
                resp = client.post("GetMatches", p)
                save_sample(f"GetMatches_s{p['SeasonId']}_c{p['CompetitionId']}_st{p['StageId']}_se{p['SeriesId']}", resp)
                summarize_matches(f"{name} | {pick['label']}", resp)
    except ApiError as exc:
        print(f"\nEroare: {exc}")
        return 1

    print("\nGata. Fișierele sunt în samples/.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
