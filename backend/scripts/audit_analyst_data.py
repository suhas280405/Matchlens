"""Read-only reconciliation of local Cricsheet files and the analyst database.

Run from any directory: python backend/scripts/audit_analyst_data.py
Only the JSON audit artifact is written; the cricket database is opened read-only.
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path

import duckdb


ROOT = Path(__file__).resolve().parents[2]
RCB_NAMES = {"Royal Challengers Bangalore", "Royal Challengers Bengaluru"}
ROHIT_ID = "740742ef"
BHUVNESHWAR_ID = "2e81a32d"
CUTOFF = "2026-05-10"
# These dismissals are credited to the bowler. Run-outs are counted separately.
BOWLER_WICKETS = {"bowled", "caught", "caught and bowled", "lbw", "stumped", "hit wicket"}


def new_slice():
    return {"matches": set(), "runs": 0, "delivery_records": 0,
            "balls_faced": 0, "bowler_dismissals": 0, "batter_dismissals": 0,
            "fours": 0, "sixes": 0, "wides": 0, "no_balls": 0}


def add_slice(result, match_id, delivery):
    extras = delivery.get("extras", {})
    runs = delivery["runs"]["batter"]
    result["matches"].add(match_id)
    result["runs"] += runs
    result["delivery_records"] += 1
    # Balls faced and legal balls are different denominators: exclude wides
    # from balls faced; exclude both wides and no-balls from legal balls.
    result["balls_faced"] += int(not extras.get("wides", 0))
    result["wides"] += int(bool(extras.get("wides", 0)))
    result["no_balls"] += int(bool(extras.get("noballs", 0)))
    result["fours"] += int(runs == 4 and not delivery["runs"].get("non_boundary", False))
    result["sixes"] += int(runs == 6 and not delivery["runs"].get("non_boundary", False))
    for wicket in delivery.get("wickets", []):
        is_striker = wicket.get("player_out") == delivery.get("batter")
        result["bowler_dismissals"] += int(is_striker and wicket["kind"] in BOWLER_WICKETS)
        result["batter_dismissals"] += int(is_striker and wicket["kind"] != "retired hurt")


def finish_slice(value):
    result = dict(value)
    result["match_ids"] = sorted(result.pop("matches"))
    result["matches"] = len(result["match_ids"])
    result["strike_rate"] = round(result["runs"] * 100 / result["balls_faced"], 2) if result["balls_faced"] else None
    return result


def audit(db_path, raw_dir, samples_dir):
    con = duckdb.connect(str(db_path), read_only=True)
    try:
        table_names = [row[0] for row in con.execute("SHOW TABLES").fetchall()]
        tables = {name: {"rows": con.execute(f'SELECT COUNT(*) FROM "{name}"').fetchone()[0],
                         "columns": [row[0] for row in con.execute(f'DESCRIBE "{name}"').fetchall()]}
                  for name in table_names}
        matches = {str(row[0]): {"season": str(row[1]), "date": str(row[2])}
                   for row in con.execute("SELECT match_id, season, match_date FROM matches").fetchall()}
        db_rows = con.execute("""SELECT match_id, innings, over_num, ball_num,
            batter, bowler, non_striker, runs_batter, runs_extras, runs_total,
            legal_ball_num FROM deliveries""").fetchall()
        db_by_match = defaultdict(dict)
        for row in db_rows:
            db_by_match[str(row[0])][tuple(row[1:4])] = tuple(row[4:])
        checkpoint_summary = {str(row[0]): {"rows": row[1], "targets": row[2]}
                              for row in con.execute("""SELECT match_id, COUNT(*),
                              LIST(DISTINCT target_runs) FROM chase_checkpoints GROUP BY match_id""").fetchall()}
        db_examples = {}
        scopes = {
            "rohit_vs_rcb": "d.bowling_team IN ('Royal Challengers Bangalore', 'Royal Challengers Bengaluru')",
            "rohit_for_mi_vs_rcb": "d.batting_team = 'Mumbai Indians' AND d.bowling_team IN ('Royal Challengers Bangalore', 'Royal Challengers Bengaluru')",
            "rohit_vs_bhuvneshwar_all_ipl_teams": "d.bowler = 'B Kumar'",
            "rohit_vs_bhuvneshwar_for_rcb": "d.bowler = 'B Kumar' AND d.bowling_team IN ('Royal Challengers Bangalore', 'Royal Challengers Bengaluru')",
        }
        for key, condition in scopes.items():
            row = con.execute(f"""SELECT COUNT(DISTINCT d.match_id), COUNT(*),
                COALESCE(SUM(runs_batter),0),
                COALESCE(SUM(CASE WHEN COALESCE(extra_type,'') <> 'wides' THEN 1 ELSE 0 END),0)
                FROM deliveries d JOIN matches m USING(match_id)
                WHERE d.batter = 'RG Sharma' AND m.match_date < CAST(? AS DATE)
                AND ({condition})""", [CUTOFF]).fetchone()
            db_examples[key] = dict(zip(("matches", "delivery_records", "runs", "balls_faced"), row))
    finally:
        con.close()

    seasons = defaultdict(Counter)
    metadata = Counter()
    versions = Counter()
    field_presence = {"info": Counter(), "innings": Counter(), "delivery": Counter()}
    mismatch_fields = Counter()
    replacement_reasons = Counter()
    source_matches = set()
    missing, partial, mismatched, shortened, target_revisions = [], [], [], [], []
    example_rows = defaultdict(list)
    slices = {key: new_slice() for key in scopes}
    manifest = hashlib.sha256()
    raw_delivery_count = 0
    sample_parity = []
    checkpoint_issues = {"target_disagreements": [], "shortened_chases": [], "without_recorded_winner": []}
    for path in sorted(raw_dir.glob("*.json")):
        contents = path.read_bytes()
        manifest.update(path.name.encode() + b"\0" + hashlib.sha256(contents).digest())
        data = json.loads(contents)
        match_id = path.stem
        info = data["info"]
        field_presence["info"].update(info.keys())
        source_matches.add(match_id)
        season = str(info["season"])
        counts = seasons[season]
        counts["raw_matches"] += 1
        counts["db_matches_with_deliveries"] += int(bool(db_by_match.get(match_id)))
        counts["db_deliveries"] += len(db_by_match.get(match_id, {}))
        versions[str(data.get("meta", {}).get("data_version"))] += 1
        for field in ("players", "registry", "toss", "venue", "missing", "supersubs"):
            metadata[f"matches_with_{field}"] += int(bool(info.get(field)))
        metadata["matches_without_winner"] += int(not info.get("outcome", {}).get("winner"))
        people = info.get("registry", {}).get("people", {})
        rohit_names = {name for name, identifier in people.items() if identifier == ROHIT_ID}
        bhuvi_names = {name for name, identifier in people.items() if identifier == BHUVNESHWAR_ID}
        date = str(info["dates"][0])
        checkpoint = checkpoint_summary.get(match_id)
        chase = next((inn for inn in data.get("innings", [])[1:] if not inn.get("super_over")), {})
        recorded_target = chase.get("target", {})
        if checkpoint:
            if recorded_target.get("runs") is not None and checkpoint["targets"] != [recorded_target["runs"]]:
                checkpoint_issues["target_disagreements"].append({"match_id": match_id,
                    "recorded_target": recorded_target["runs"], "database_targets": checkpoint["targets"], "rows": checkpoint["rows"]})
            if float(recorded_target.get("overs", info.get("overs", 20))) < 20:
                checkpoint_issues["shortened_chases"].append({"match_id": match_id,
                    "recorded_overs": recorded_target.get("overs", info.get("overs")), "rows": checkpoint["rows"]})
            if not info.get("outcome", {}).get("winner"):
                checkpoint_issues["without_recorded_winner"].append({"match_id": match_id,
                    "outcome": info.get("outcome"), "rows": checkpoint["rows"]})
        raw_rows = {}
        first_innings_runs = None
        for inn_num, inn in enumerate(data.get("innings", []), 1):
            field_presence["innings"].update(inn.keys())
            super_over = bool(inn.get("super_over", False))
            metadata["super_over_innings"] += int(super_over)
            metadata["innings_with_powerplays"] += int(bool(inn.get("powerplays")))
            metadata["innings_with_miscounted_overs"] += int(bool(inn.get("miscounted_overs")))
            target = inn.get("target", {})
            metadata["innings_with_target"] += int(bool(target))
            if target and float(target.get("overs", info.get("overs", 20))) < 20:
                shortened.append(match_id)
            if inn_num == 2 and target and first_innings_runs is not None and target.get("runs") != first_innings_runs + 1:
                target_revisions.append(match_id)
            legal = 0
            total_runs = 0
            opponent = next((team for team in info["teams"] if team != inn["team"]), None)
            for over in inn.get("overs", []):
                for ball_num, delivery in enumerate(over["deliveries"], 1):
                    field_presence["delivery"].update(delivery.keys())
                    extras = delivery.get("extras", {})
                    legal += int(not extras.get("wides", 0) and not extras.get("noballs", 0))
                    runs = delivery["runs"]
                    total_runs += runs["total"]
                    raw_rows[(inn_num, over["over"], ball_num)] = (
                        delivery["batter"], delivery["bowler"], delivery["non_striker"],
                        runs["batter"], runs["extras"], runs["total"], legal)
                    metadata["deliveries_with_multiple_extra_types"] += int(len(extras) > 1)
                    metadata["deliveries_with_replacements"] += int(bool(delivery.get("replacements")))
                    for replacements in delivery.get("replacements", {}).values():
                        replacement_reasons.update(str(item.get("reason", "unknown")) for item in replacements)
                    metadata["deliveries_with_multiple_wickets"] += int(len(delivery.get("wickets", [])) > 1)
                    metadata["deliveries_with_non_boundary_runs"] += int(bool(runs.get("non_boundary")))
                    if date < CUTOFF and not super_over and delivery["batter"] in rohit_names:
                        if opponent in RCB_NAMES:
                            add_slice(slices["rohit_vs_rcb"], match_id, delivery)
                            if inn["team"] == "Mumbai Indians":
                                add_slice(slices["rohit_for_mi_vs_rcb"], match_id, delivery)
                        if delivery["bowler"] in bhuvi_names:
                            add_slice(slices["rohit_vs_bhuvneshwar_all_ipl_teams"], match_id, delivery)
                            if opponent in RCB_NAMES:
                                add_slice(slices["rohit_vs_bhuvneshwar_for_rcb"], match_id, delivery)
            if inn_num == 1:
                first_innings_runs = total_runs
        raw_delivery_count += len(raw_rows)
        counts["raw_deliveries"] += len(raw_rows)
        stored = db_by_match.get(match_id, {})
        missing_keys = raw_rows.keys() - stored.keys()
        extra_keys = stored.keys() - raw_rows.keys()
        unequal = [key for key in raw_rows.keys() & stored.keys() if raw_rows[key] != stored[key]]
        if not stored and raw_rows:
            missing.append(match_id)
        elif missing_keys or extra_keys:
            partial.append({"match_id": match_id, "raw_deliveries": len(raw_rows), "db_deliveries": len(stored),
                            "missing_keys": len(missing_keys), "extra_keys": len(extra_keys)})
        if unequal:
            mismatched.append({"match_id": match_id, "unequal_rows": len(unequal)})
            for key in unequal:
                for field, raw_value, db_value in zip(
                    ("batter", "bowler", "non_striker", "runs_batter", "runs_extras", "runs_total", "legal_ball_num"),
                    raw_rows[key], stored[key],
                ):
                    if raw_value != db_value:
                        mismatch_fields[field] += 1
            for key in sorted(unequal)[:2]:
                if len(example_rows["value_mismatches"]) < 10:
                    example_rows["value_mismatches"].append({"match_id": match_id, "key": key,
                        "raw": raw_rows[key], "db": stored[key]})
        sample = samples_dir / path.name
        if sample.is_file():
            sample_parity.append({"match_id": match_id, "semantic_match": json.loads(sample.read_bytes()) == data})

    return {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "scope": "Local files only; not an independent verification of every source scorecard",
        "database": str(db_path.relative_to(ROOT)) if db_path.is_relative_to(ROOT) else str(db_path),
        "database_sha256": hashlib.sha256(db_path.read_bytes()).hexdigest(),
        "raw_manifest_sha256": manifest.hexdigest(),
        "tables": tables,
        "coverage": {"catalog_matches": len(matches), "raw_files": len(source_matches),
                     "db_matches_with_deliveries": len(db_by_match), "raw_deliveries": raw_delivery_count,
                     "db_deliveries": len(db_rows),
                     "duplicate_db_delivery_coordinates": len(db_rows) - sum(map(len, db_by_match.values())),
                     "raw_missing_from_catalog": sorted(source_matches - matches.keys()),
                     "catalog_without_raw": sorted(matches.keys() - source_matches),
                     "catalog_date_range": [min(m["date"] for m in matches.values()), max(m["date"] for m in matches.values())]},
        "season_coverage": {s: dict(v) for s, v in sorted(seasons.items())},
        "raw_metadata": dict(metadata), "raw_format_versions": dict(versions),
        "raw_field_presence": {scope: dict(counts) for scope, counts in field_presence.items()},
        "replacement_reasons": dict(replacement_reasons),
        "reconciliation": {"matches_without_any_db_deliveries": missing,
                           "matches_with_partial_or_extra_db_delivery_keys": partial,
                           "matches_with_core_value_mismatches": mismatched,
                           "mismatch_examples": dict(example_rows),
                           "unequal_field_counts": dict(mismatch_fields),
                           "compared_core_fields": ["batter", "bowler", "non_striker", "runs_batter", "runs_extras", "runs_total", "legal_ball_num"],
                           "sample_file_parity": sample_parity},
        "special_cases": {"shortened_target_match_ids": sorted(set(shortened)),
                          "target_not_first_innings_plus_one_match_ids": sorted(set(target_revisions))},
        "checkpoint_integrity": checkpoint_issues,
        "contextual_example": {"cutoff_exclusive": CUTOFF, "exclude_super_overs": True,
                               "player_id": ROHIT_ID, "bowler_id": BHUVNESHWAR_ID,
                               "rcb_aliases": sorted(RCB_NAMES),
                               "raw": {key: finish_slice(value) for key, value in slices.items()},
                               "database": db_examples},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=ROOT / "backend/data/ipl.duckdb")
    parser.add_argument("--raw", type=Path, default=ROOT / "backend/data/raw/matches")
    parser.add_argument("--samples", type=Path, default=ROOT / "backend/data/sample_matches")
    parser.add_argument("--output", type=Path, default=ROOT / "docs/analyst_data_audit.json")
    args = parser.parse_args()
    report = audit(args.db.resolve(), args.raw.resolve(), args.samples.resolve())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2, default=str) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(args.output), "coverage": report["coverage"],
                      "season_coverage": report["season_coverage"],
                      "raw_metadata": report["raw_metadata"],
                      "reconciliation_counts": {k: len(v) for k, v in report["reconciliation"].items() if isinstance(v, list)},
                      "special_cases": report["special_cases"],
                      "contextual_example": report["contextual_example"]}, indent=2))


if __name__ == "__main__":
    main()
