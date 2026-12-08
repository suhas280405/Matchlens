"""Replay-verified match library for the MatchLens discovery page.

The library is derived from the existing DuckDB `matches` table plus the raw
Cricsheet files on disk. A match is only offered as playable when its replay
file exists, so the UI never presents a match the replay engine cannot load.

Cards intentionally omit the result (winner, margin, player of the match):
discovery should not spoil a replay.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Optional

from .config import RAW_MATCHES_DIR, SAMPLE_MATCHES_DIR, DEFAULT_MATCH_ID, DEMO_MATCH_ONLY

FEATURED_MATCH_ID = DEFAULT_MATCH_ID
FEATURED_SEASON = "2026"

# Only the last few fixtures of each season are read from disk to recover the
# knockout stage label. Finals sit at the end of every season's schedule, so a
# small window keeps the first library load fast (about 50 small file reads).
KNOCKOUT_WINDOW_PER_SEASON = 3


def replay_path(match_id: str) -> Optional[Path]:
    """Return the replay file for a match, if one is bundled."""
    if DEMO_MATCH_ONLY and str(match_id) != DEFAULT_MATCH_ID:
        return None
    for candidate in (
        SAMPLE_MATCHES_DIR / f"{match_id}.json",
        RAW_MATCHES_DIR / f"{match_id}.json",
    ):
        if candidate.is_file():
            return candidate
    return None


def is_replay_available(match_id: str) -> bool:
    return replay_path(match_id) is not None


@lru_cache(maxsize=1)
def _knockout_stages() -> Dict[str, Dict[str, str]]:
    """Stage/event labels for the final few fixtures of each season."""
    from .data.db import DuckDBService

    connection = DuckDBService().get_connection()
    try:
        rows = connection.execute(
            """
            SELECT match_id, season
            FROM matches
            ORDER BY season ASC, match_date DESC
            """
        ).fetchall()
    finally:
        connection.close()

    per_season: Dict[str, int] = {}
    candidates: List[str] = []
    for match_id, season in rows:
        season_key = str(season)
        seen = per_season.get(season_key, 0)
        if seen >= KNOCKOUT_WINDOW_PER_SEASON:
            continue
        per_season[season_key] = seen + 1
        candidates.append(str(match_id))

    stages: Dict[str, Dict[str, str]] = {}
    for match_id in candidates:
        path = replay_path(match_id)
        if path is None:
            continue
        try:
            with open(path, "r", encoding="utf-8") as handle:
                info = json.load(handle).get("info", {})
        except (OSError, ValueError):
            continue
        event = info.get("event") or {}
        stages[match_id] = {
            "stage": str(event.get("stage") or ""),
            "event": str(event.get("name") or ""),
        }
    return stages


def _card(row: tuple, stage: str) -> Dict[str, Any]:
    match_id, season, match_date, venue, city, team1, team2 = row[:7]
    return {
        "match_id": str(match_id),
        "season": str(season or ""),
        "match_date": str(match_date or ""),
        "venue": str(venue or ""),
        "city": str(city or ""),
        "team1": str(team1 or ""),
        "team2": str(team2 or ""),
        "stage": stage,
        "replay_available": True,
    }


def _dedupe(cards: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    seen = set()
    unique = []
    for card in cards:
        if card["match_id"] in seen:
            continue
        seen.add(card["match_id"])
        unique.append(card)
    return unique


@lru_cache(maxsize=1)
def build_library() -> Dict[str, Any]:
    """Build the discovery payload once per process (the catalog is static)."""
    from .data.db import DuckDBService

    connection = DuckDBService().get_connection()
    try:
        rows = connection.execute(
            """
            SELECT
                match_id, season, CAST(match_date AS VARCHAR) AS match_date,
                venue, city, team1, team2,
                winner, win_by_runs, win_by_wickets, is_super_over
            FROM matches
            WHERE team1 IS NOT NULL AND team2 IS NOT NULL
            ORDER BY match_date DESC
            """
        ).fetchall()
    finally:
        connection.close()

    stages = _knockout_stages()

    catalog: List[Dict[str, Any]] = []
    outcomes: List[Dict[str, Any]] = []
    for row in rows:
        match_id = str(row[0])
        if not is_replay_available(match_id):
            continue
        card = _card(row, stages.get(match_id, {}).get("stage", ""))
        catalog.append(card)
        outcomes.append(
            {
                "match_id": match_id,
                "winner": str(row[7] or ""),
                "win_by_runs": int(row[8] or 0),
                "win_by_wickets": int(row[9] or 0),
                "is_super_over": bool(row[10]),
            }
        )

    by_id = {card["match_id"]: card for card in catalog}

    featured = by_id.get(FEATURED_MATCH_ID)
    if featured is None:
        featured = next(
            (
                card
                for card in catalog
                if card["stage"] == "Final" and card["season"] == FEATURED_SEASON
            ),
            catalog[0] if catalog else None,
        )

    finals = _dedupe([card for card in catalog if card["stage"] == "Final"])[:12]

    close_chases = []
    for outcome in outcomes:
        margin_wickets = outcome["win_by_wickets"]
        margin_runs = outcome["win_by_runs"]
        is_close = (
            outcome["is_super_over"]
            or (margin_wickets > 0 and margin_wickets <= 2)
            or (0 < margin_runs <= 6)
        )
        if is_close:
            close_chases.append(by_id[outcome["match_id"]])
    close_chases = _dedupe(close_chases)[:14]

    recent = catalog[:14]

    team_counts: Dict[str, int] = {}
    for card in catalog:
        for team in (card["team1"], card["team2"]):
            if team:
                team_counts[team] = team_counts.get(team, 0) + 1

    teams = [
        {"name": name, "matches": count}
        for name, count in sorted(team_counts.items(), key=lambda item: item[0])
    ]
    seasons = sorted({card["season"] for card in catalog if card["season"]}, reverse=True)

    return {
        "featured": featured,
        "collections": [
            {
                "id": "finals",
                "title": "Iconic finals",
                "subtitle": "Every final with a verified ball-by-ball replay",
                "matches": finals,
            },
            {
                "id": "chases",
                "title": "Close chases",
                "subtitle": "Tight finishes, down to a handful of runs or wickets",
                "matches": close_chases,
            },
            {
                "id": "recent",
                "title": "Recent matches",
                "subtitle": "The latest replays in the archive",
                "matches": recent,
            },
        ],
        "teams": teams,
        "seasons": seasons,
        "catalog": catalog,
        "total_available": len(catalog),
    }
