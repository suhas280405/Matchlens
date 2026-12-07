"""Build the single-match Analyst demo cache without changing DuckDB.

python backend/scripts/build_demo_analyst_cache.py
Uses existing raw files once; the running demo reads only the generated JSON.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from backend.app.engine.replay_feed import ReplayMatchFeed

MATCH_ID = "1529297"
CACHE_DIR = ROOT / "backend/data/demo_cache"
BOWLER_WICKETS = {"bowled", "caught", "caught and bowled", "lbw", "stumped", "hit wicket"}


def canonical(team):
    return "Royal Challengers Bengaluru" if team == "Royal Challengers Bangalore" else team


def metric():
    return {"delivery_records": 0, "runs": 0, "balls_faced": 0, "legal_balls": 0,
            "runs_conceded": 0, "striker_dismissals": 0, "bowler_wickets": 0,
            "dot_balls": 0, "fours": 0, "sixes": 0}


def count_ball(result, delivery):
    extras = delivery.get("extras", {})
    runs = delivery["runs"]
    legal = not extras.get("wides") and not extras.get("noballs")
    result["delivery_records"] += 1
    result["runs"] += runs["batter"]
    result["balls_faced"] += int(not extras.get("wides"))
    result["legal_balls"] += int(legal)
    result["runs_conceded"] += runs["batter"] + extras.get("wides", 0) + extras.get("noballs", 0)
    result["dot_balls"] += int(legal and runs["total"] == 0)
    for amount, key in ((4, "fours"), (6, "sixes")):
        result[key] += int(runs["batter"] == amount and not runs.get("non_boundary"))
    for wicket in delivery.get("wickets", []):
        result["striker_dismissals"] += int(wicket["player_out"] == delivery["batter"] and wicket["kind"] != "retired hurt")
        result["bowler_wickets"] += int(wicket["kind"] in BOWLER_WICKETS)


def finish(values):
    result = dict(values)
    if "match_ids" in result:
        result["match_ids"] = sorted(result["match_ids"])
        result["matches"] = len(result["match_ids"])
    result["strike_rate"] = round(100 * result["runs"] / result["balls_faced"], 2) if result["balls_faced"] else None
    result["economy"] = round(6 * result["runs_conceded"] / result["legal_balls"], 2) if result["legal_balls"] else None
    return result


def add_scoped(collection, key, match_id, delivery):
    value = collection.setdefault(key, {**metric(), "match_ids": set()})
    value["match_ids"].add(match_id)
    count_ball(value, delivery)


def match_twins(snapshot, checkpoints):
    if snapshot["innings"] != 2 or snapshot["runs_needed"] <= 0 or not snapshot["balls_remaining"]:
        return None
    best = {}
    for item in checkpoints:
        db = abs(item["balls_remaining"] - snapshot["balls_remaining"])
        dw = abs(item["wickets"] - snapshot["wickets"])
        if db > 12 or dw > 2 or abs(item["runs_needed"] - snapshot["runs_needed"]) > max(6, round(snapshot["runs_needed"] * .25)):
            continue
        score = .35 * db + .35 * dw * 6 + .30 * abs(item["rrr"] - snapshot["rrr"]) * 4
        if item["match_id"] not in best or score < best[item["match_id"]][0]:
            best[item["match_id"]] = (score, item)
    ranked = sorted(best.values(), key=lambda x: (x[0], x[1]["match_id"]))
    return {"status": "derived", "sample_matches": len(best),
            "historical_chase_success_pct": round(100 * sum(x[1]["chase_won"] for x in ranked) / len(best), 1) if len(best) >= 10 else None,
            "label": "Historical comparable-chase success; not live win probability",
            "filters": {"balls_tolerance": 12, "wickets_tolerance": 2, "runs_tolerance": max(6, round(snapshot["runs_needed"] * .25)), "minimum_matches_for_rate": 10},
            "examples": [{**item, "distance": round(score, 2)} for score, item in ranked[:3]]}


def build():
    editorial = json.loads((CACHE_DIR / f"{MATCH_ID}.editorial.json").read_text(encoding="utf-8"))
    path = ROOT / f"backend/data/sample_matches/{MATCH_ID}.json"
    demo = json.loads(path.read_text(encoding="utf-8"))
    info = demo["info"]
    cutoff = info["dates"][0]
    ids = info["registry"]["people"]
    roster = {ids[name]: {"name": name, "team": canonical(team)} for team, names in info["players"].items() for name in names}
    for person in roster.values():
        person.update(dict(zip(editorial["player_metadata_columns"], editorial["player_metadata"][person["name"]])))
        person["metadata_status"] = "sourced_profile"
    history = {pid: {"opponent_batting": {}, "opponent_bowling": {}, "recent_batting": [], "recent_bowling": []} for pid in roster}
    matchups, checkpoints, venue_matches, meetings = {}, [], [], []
    pressure_deliveries = defaultdict(list)
    historical_files = 0
    manifest = hashlib.sha256()
    for raw_path in sorted((ROOT / "backend/data/raw/matches").glob("*.json")):
        contents = raw_path.read_bytes()
        match = json.loads(contents)
        meta = match["info"]
        date = meta["dates"][0]
        if date >= cutoff or raw_path.stem == MATCH_ID:
            continue
        historical_files += 1
        manifest.update(raw_path.name.encode() + hashlib.sha256(contents).digest())
        names = meta["registry"]["people"]
        teams = [canonical(t) for t in meta["teams"]]
        outcome = meta.get("outcome", {})
        innings_totals = []
        for inn_num, inn in enumerate(match["innings"], 1):
            if inn.get("super_over"):
                continue
            batting_team = canonical(inn["team"])
            bowling_team = next(t for t in teams if t != batting_team)
            batters, bowlers = {}, {}
            score = wickets = legal_balls = 0
            target = inn.get("target", {})
            for over in inn["overs"]:
                for delivery in over["deliveries"]:
                    batter, bowler = names[delivery["batter"]], names[delivery["bowler"]]
                    if (batter in roster and inn_num == 2 and target.get("overs") == 20
                        and innings_totals and target.get("runs") == innings_totals[0] + 1
                        and outcome.get("winner") and outcome.get("result") != "tie"
                        and not outcome.get("method") and legal_balls < 120 and score < target["runs"]):
                        pressure_deliveries[batter].append((raw_path.stem, 120 - legal_balls,
                            wickets, target["runs"] - score, delivery))
                    score += delivery["runs"]["total"]
                    extras = delivery.get("extras", {})
                    legal_balls += int(not extras.get("wides") and not extras.get("noballs"))
                    wickets += sum(w["kind"] != "retired hurt" for w in delivery.get("wickets", []))
                    phase = "powerplay" if over["over"] < 6 else "middle" if over["over"] < 15 else "death"
                    if batter in roster:
                        count_ball(batters.setdefault(batter, metric()), delivery)
                        opponent = next(t for t in info["teams"] if canonical(t) != roster[batter]["team"])
                        if bowling_team == canonical(opponent):
                            for scope in ("all_teams", phase):
                                add_scoped(history[batter]["opponent_batting"], scope, raw_path.stem, delivery)
                            if batting_team == roster[batter]["team"]:
                                add_scoped(history[batter]["opponent_batting"], "current_team", raw_path.stem, delivery)
                    if bowler in roster:
                        count_ball(bowlers.setdefault(bowler, metric()), delivery)
                        opponent = next(t for t in info["teams"] if canonical(t) != roster[bowler]["team"])
                        if batting_team == canonical(opponent):
                            for scope in ("all_teams", phase):
                                add_scoped(history[bowler]["opponent_bowling"], scope, raw_path.stem, delivery)
                            if bowling_team == roster[bowler]["team"]:
                                add_scoped(history[bowler]["opponent_bowling"], "current_team", raw_path.stem, delivery)
                    if batter in roster and bowler in roster and roster[batter]["team"] != roster[bowler]["team"]:
                        add_scoped(matchups, f"{batter}:{bowler}", raw_path.stem, delivery)
                # Restrict comparison pool to unshortened, untied regulation chases.
                if (inn_num == 2 and target.get("overs") == 20 and innings_totals
                    and target.get("runs") == innings_totals[0] + 1 and outcome.get("winner")
                    and outcome.get("result") != "tie" and not outcome.get("method")
                    and 0 < legal_balls < 120 and score < target["runs"]):
                    checkpoints.append({"match_id": raw_path.stem, "date": date, "venue": meta["venue"],
                        "batting_team": batting_team, "bowling_team": bowling_team, "target": target["runs"],
                        "runs_needed": target["runs"] - score, "balls_remaining": 120 - legal_balls,
                        "wickets": wickets, "rrr": (target["runs"] - score) * 6 / (120 - legal_balls),
                        "chase_won": canonical(outcome["winner"]) == batting_team})
            for pid, values in batters.items():
                history[pid]["recent_batting"].append({"match_id": raw_path.stem, "date": date,
                    "team": batting_team, "opponent": bowling_team, "venue": meta["venue"], **finish(values)})
            for pid, values in bowlers.items():
                history[pid]["recent_bowling"].append({"match_id": raw_path.stem, "date": date,
                    "team": bowling_team, "opponent": batting_team, "venue": meta["venue"], **finish(values)})
            innings_totals.append(score)
        if "Shaheed Veer Narayan Singh" in meta["venue"] and innings_totals:
            venue_matches.append({"match_id": raw_path.stem, "date": date, "first_innings_runs": innings_totals[0],
                                  "winner": outcome.get("winner"), "overs_limit": meta.get("overs")})
        if set(teams) == set(info["teams"]):
            meetings.append({"match_id": raw_path.stem, "date": date, "venue": meta["venue"],
                             "winner": canonical(outcome["winner"]) if outcome.get("winner") else None,
                             "result": outcome.get("result"), "eliminator": outcome.get("eliminator")})
    if historical_files < 1000:
        raise RuntimeError("The demo cache requires the existing full raw archive at build time.")
    for player in history.values():
        for scope in ("opponent_batting", "opponent_bowling"):
            player[scope] = {key: finish(value) for key, value in player[scope].items()}
        for scope in ("recent_batting", "recent_bowling"):
            player[scope] = sorted(player[scope], key=lambda x: (x["date"], x["match_id"]), reverse=True)[:10]

    feed = ReplayMatchFeed(MATCH_ID)
    snapshots, events = [], []
    dismissed = set()
    partnership_innings, partnership_runs, partnership_balls = 1, 0, 0
    active = {team: list(names) for team, names in editorial["starting_xi"].items()}
    substitutions = []
    boundary_runs = []
    bowling_events = []
    ordinal = 0
    for innings, inn in enumerate(demo["innings"], 1):
        for over in inn["overs"]:
            for ball, delivery in enumerate(over["deliveries"], 1):
                extra = delivery.get("extras", {})
                bowling_events.append({"bowler_runs": delivery["runs"]["batter"] + extra.get("wides", 0) + extra.get("noballs", 0),
                    "bowler_wickets": sum(w["kind"] in BOWLER_WICKETS for w in delivery.get("wickets", []))})
                batter_runs = delivery["runs"]["batter"]
                boundary_runs.append(batter_runs if batter_runs in (4, 6) and not delivery["runs"].get("non_boundary") else 0)
                for substitution in delivery.get("replacements", {}).get("match", []):
                    substitutions.append({"effective_delivery_index": ordinal + 1, **substitution})
                ordinal += 1
    for index in range(len(feed.deliveries) + 1):
        if index:
            event = feed.step_next()
            if event.innings != partnership_innings:
                partnership_innings, partnership_runs, partnership_balls = event.innings, 0, 0
            partnership_runs += event.runs_total
            partnership_balls += int(event.extra_type not in ("wides", "noballs"))
            if event.is_wicket:
                dismissed.add((event.innings, event.player_dismissed))
                partnership_runs = partnership_balls = 0
            for sub in substitutions:
                if sub["effective_delivery_index"] == index:
                    active[sub["team"]].remove(sub["out"])
                    active[sub["team"]].append(sub["in"])
            events.append({"delivery_index": index, "innings": event.innings, "over": event.over,
                           "delivery_in_over": event.ball, "non_striker": event.non_striker,
                           "player_dismissed": event.player_dismissed, "extra_type": event.extra_type,
                           "runs": event.runs_total, "batter_runs": event.runs_batter,
                           "boundary_runs": boundary_runs[index - 1], **bowling_events[index - 1],
                           "legal": event.extra_type not in ("wides", "noballs"),
                           "wicket": event.is_wicket, "batter": event.batter, "bowler": event.bowler})
        state = feed.get_current_state()
        resources = []
        for name in active[state.bowling_team]:
            player = roster[ids[name]]
            if not player.get("bowling_group"):
                continue
            bowling = state.all_bowlers.get(name)
            balls = bowling.balls if bowling else 0
            resources.append({"player_id": ids[name], "name": name, "balls_bowled": balls,
                              "quota_balls_remaining": max(0, 24 - balls),
                              "runs_conceded": bowling.runs if bowling else 0,
                              "wickets": bowling.wickets if bowling else 0,
                              "bowling_group": player["bowling_group"],
                              "used_in_innings": bool(bowling),
                              "availability": "active_lineup_not_medical_confirmation"})
        snapshot = {"delivery_index": index, "innings": state.current_innings, "runs": state.runs,
                    "wickets": state.wickets, "legal_balls": state.legal_balls_bowled,
                    "overs": state.overs_completed, "balls_remaining": state.balls_remaining,
                    "runs_needed": state.runs_needed, "rrr": state.rrr,
                    "batting_team": state.batting_team, "bowling_team": state.bowling_team,
                    "last_delivery_batter": state.striker.name if state.striker else None,
                    "last_delivery_non_striker": state.non_striker.name if state.non_striker else None,
                    "current_batters": [b.name for b in (state.striker, state.non_striker)
                                        if b and (state.current_innings, b.name) not in dismissed],
                    "partnership": {"runs": partnership_runs, "legal_balls": partnership_balls},
                    "bowler": state.current_bowler.name if state.current_bowler else None,
                    "active_lineups": {team: list(names) for team, names in active.items()},
                    "bowling_resources": resources}
        snapshot["match_twins"] = match_twins(snapshot, checkpoints)
        pressure = []
        if snapshot["innings"] == 2 and snapshot["runs_needed"] > 0 and snapshot["balls_remaining"] > 0 and snapshot["wickets"] < 10:
            for name in snapshot["current_batters"]:
                pid = ids[name]
                values = {**metric(), "match_ids": set()}
                for mid, balls_left, wkts, needed, delivery in pressure_deliveries[pid]:
                    if (abs(balls_left - snapshot["balls_remaining"]) <= 12 and abs(wkts - snapshot["wickets"]) <= 2
                        and abs(needed - snapshot["runs_needed"]) <= max(6, round(snapshot["runs_needed"] * .25))):
                        values["match_ids"].add(mid)
                        count_ball(values, delivery)
                pressure.append({"player_id": pid, "name": name, **finish(values)})
        snapshot["similar_situation_batters"] = pressure
        snapshots.append(snapshot)
    return {"schema_version": 1, "match_id": MATCH_ID,
        "built_at_utc": datetime.now(timezone.utc).isoformat(),
        "match": {"date": cutoff, "venue": info["venue"], "teams": info["teams"],
                  "scheduled_start": editorial["scheduled_start"], "toss": info["toss"]},
        "provenance": {"historical_cutoff_exclusive": cutoff, "historical_files": historical_files,
                       "historical_manifest_sha256": manifest.hexdigest(),
                       "replay_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                       "source": "Local Cricsheet JSON; computed directly, independent of incomplete DuckDB aggregates",
                       "attribution": "Cricsheet https://cricsheet.org/ — Open Data Commons Attribution, https://cricsheet.org/licensing/"},
        "metric_definitions": {"runs": "Batter runs, excluding extras",
            "balls_faced": "Delivery records excluding wides; separate from legal balls",
            "runs_conceded": "Batter runs plus wides and no-ball penalties; excludes byes and leg-byes",
            "striker_dismissals": "Dismissals of the striker on these deliveries, including run-outs; not batting average or bowler wickets",
            "bowler_wickets": "Bowled, caught, caught-and-bowled, lbw, stumped and hit-wicket only",
            "dot_balls": "Legal deliveries with zero team runs",
            "absent_matchup": "No previous encounter found in the covered historical source; do not invent an advantage"},
        "sources": editorial["sources"], "conditions": editorial["conditions"],
        "post_match_context": editorial["post_match_context"], "demo_scenarios": editorial["demo_scenarios"],
        "players": roster, "player_history": history,
        "matchups": {key: finish(value) for key, value in matchups.items()},
        "venue_history": {"matches": venue_matches, "sample_matches": len(venue_matches),
                          "average_first_innings_runs": round(sum(x["first_innings_runs"] for x in venue_matches) / len(venue_matches), 1) if venue_matches else None},
        "team_meetings": sorted(meetings, key=lambda x: x["date"], reverse=True),
        "substitutions": substitutions, "events": events, "snapshots": snapshots,
        "limits": editorial["limits"] + ["Phase splits use 1–6, 7–15 and 16–20 over bands; historical shortened games remain included in player records.",
            "Recent form lists the last ten innings with a faced or bowled delivery; DNB appearances are excluded.",
            "Venue history is a small historical sample, not a prediction of today's pitch.",
            "Quota is four overs for this full-length match; listed bowling styles do not imply a tactical recommendation or medical availability."]}


if __name__ == "__main__":
    result = build()
    output = CACHE_DIR / f"{MATCH_ID}.json"
    output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(output), "size_kb": round(output.stat().st_size / 1024),
                      "historical_files": result["provenance"]["historical_files"],
                      "players": len(result["players"]), "matchups": len(result["matchups"]),
                      "snapshots": len(result["snapshots"])}))
