"""Small, offline cache reader for the featured Analyst demo."""
from functools import lru_cache
import json

from ..config import DATA_DIR


@lru_cache(maxsize=3)
def load_demo_cache(match_id: str):
    if not match_id.isdigit():
        raise FileNotFoundError("No Analyst demo cache for this match")
    return json.loads((DATA_DIR / "demo_cache" / f"{match_id}.json").read_text(encoding="utf-8"))


def analyst_context(match_id: str, delivery_index: int):
    cache = load_demo_cache(match_id)
    index = max(0, min(delivery_index, len(cache["events"])))
    snapshot = cache["snapshots"][index]
    substitutions = [item for item in cache["substitutions"] if item["effective_delivery_index"] <= index]
    known_names = {name for names in cache["snapshots"][0]["active_lineups"].values() for name in names}
    known_names.update(item["in"] for item in substitutions)
    players = {pid: player for pid, player in cache["players"].items() if player["name"] in known_names}
    scenarios = []
    if snapshot["innings"] == 2 and snapshot["balls_remaining"] >= 6 and snapshot["runs_needed"] > 0:
        for runs in (6, 8, 12):
            remaining = max(0, snapshot["runs_needed"] - runs)
            balls = snapshot["balls_remaining"] - 6
            scenarios.append({"synthetic": True, "status": "synthetic_scenario",
                "assumed_next_over_runs": runs, "assumed_wickets_lost": 0,
                "runs_needed_after": remaining, "balls_remaining_after": balls,
                "required_rate_after": round(remaining * 6 / balls, 2) if balls and remaining else None,
                "outcome": "target_reached" if not remaining else "innings_ends_short" if not balls else "chase_continues"})
    return {
        "schema_version": cache["schema_version"], "match_id": match_id,
        "data_mode": "offline_demo_cache", "match": cache["match"], "provenance": cache["provenance"],
        "sources": cache["sources"], "conditions": cache["conditions"],
        "metric_definitions": cache["metric_definitions"],
        "players": players, "player_history": {pid: cache["player_history"][pid] for pid in players},
        "matchups": {key: value for key, value in cache["matchups"].items() if all(pid in players for pid in key.split(":"))},
        "snapshot": snapshot, "events": cache["events"][:index], "substitutions": substitutions,
        "venue_history": cache["venue_history"], "team_meetings": cache["team_meetings"],
        "what_if": scenarios, "demo_scenarios": cache["demo_scenarios"],
        "post_match_context": cache["post_match_context"] if index == len(cache["events"]) else [],
        "limits": cache["limits"],
    }
