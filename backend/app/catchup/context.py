"""Context window selection.

Builds the single deterministic context object that every capability shares:
the window boundaries, before/after snapshots, per-phase and per-innings
aggregates, and the ranked events. For ``since_last_checked`` the window starts
at the saved checkpoint, so nothing outside it can reach the narrative.
"""

from typing import Dict, List, Optional, Tuple

from ..engine.models import DeliveryEvent, MatchState
from .events import extract_events, position_label, snapshot, state_at
from .models import (
    CatchUpMode,
    InningsSummary,
    MatchContext,
    PhaseSummary,
    ScoreSnapshot,
    ViewingCheckpoint,
    WindowInfo,
)

MAX_CONTEXT_EVENTS = 10


def _phase_name(over_num: int) -> str:
    if over_num < 6:
        return "Powerplay"
    if over_num < 15:
        return "Middle overs"
    return "Death overs"


def _overs_from_legal_balls(legal_balls: int) -> float:
    return round((legal_balls // 6) + (legal_balls % 6) / 10.0, 1)


def _is_legal(delivery: DeliveryEvent) -> bool:
    return delivery.extra_type not in ("wides", "noballs")


def build_context(
    match_info: dict,
    deliveries: List[DeliveryEvent],
    from_index: int,
    to_index: int,
    mode: CatchUpMode = "get_me_up_to_speed",
    checkpoint: Optional[ViewingCheckpoint] = None,
    current_state: Optional[MatchState] = None,
) -> MatchContext:
    total = len(deliveries)
    to_index = max(0, min(to_index, total))
    from_index = max(0, min(from_index, to_index))

    state_before_obj = state_at(match_info, deliveries, from_index)
    state_now_obj = current_state or state_at(match_info, deliveries, to_index)
    state_before = snapshot(state_before_obj)
    state_now = snapshot(state_now_obj)

    window_deliveries = deliveries[from_index:to_index]
    legal_balls = sum(1 for delivery in window_deliveries if _is_legal(delivery))

    from_label = "Start of the match"
    if from_index > 0:
        # An explicit start index does not always come with a saved checkpoint
        # (for example a tool asking for a fixed window), so fall back to the
        # deterministic position label instead of dereferencing None.
        saved_label = checkpoint.position if checkpoint and checkpoint.delivery_index == from_index else ""
        if saved_label and state_before.batting_team:
            # A checkpoint stores "52/0 (4.0 ov)"; naming the batting side keeps
            # the window boundary readable next to the unmodified "to" label.
            from_label = f"{state_before.batting_team} {saved_label}"
        else:
            from_label = saved_label or state_before.label

    window = WindowInfo(
        mode=mode,
        from_index=from_index,
        to_index=to_index,
        from_label=from_label,
        to_label=state_now.label,
        deliveries_covered=len(window_deliveries),
        overs_covered=_overs_from_legal_balls(legal_balls),
        is_empty=len(window_deliveries) == 0,
    )

    events = extract_events(
        match_info,
        deliveries,
        from_index=from_index,
        to_index=to_index,
        limit=MAX_CONTEXT_EVENTS,
    )

    return MatchContext(
        match_id=str(match_info.get("match_id", "")),
        team1=str(match_info.get("teams", ["", ""])[0]) if match_info.get("teams") else "",
        team2=str(match_info.get("teams", ["", ""])[1]) if len(match_info.get("teams", [])) > 1 else "",
        venue=str(match_info.get("venue", "")),
        match_date=str(match_info.get("match_date", "")),
        season=str(match_info.get("season", "")),
        status=state_now_obj.status,
        winner=state_now_obj.winner,
        overs_limit=float(match_info.get("overs_limit") or 20.0),
        mode=mode,
        window=window,
        state_before=state_before,
        state_now=state_now,
        events=events,
        phase_summaries=_phase_summaries(window_deliveries),
        # Returning viewers receive no cumulative innings/player tables to retell.
        innings_summaries=([] if mode == 'since_last_checked' else
                           _innings_summaries(match_info, deliveries, to_index, state_now_obj)),
        milestones=[event.label for event in events if event.kind == "milestone"],
        recent_overs=_window_overs(window_deliveries) if mode == 'since_last_checked' else [
            f"Over {over.over_num + 1}: {over.runs} runs, {over.wickets} wicket(s) — {over.bowler}"
            for over in (state_now_obj.recent_overs or [])[-5:]
        ],
        match_notes=_match_notes(state_now_obj, mode),
    )


def _window_overs(deliveries: List[DeliveryEvent]) -> List[str]:
    buckets = {}
    for d in deliveries:
        key = (d.innings, d.over)
        runs, wickets, count = buckets.get(key, (0, 0, 0))
        buckets[key] = (runs + d.runs_total, wickets + int(d.is_wicket), count + 1)
    return [f"Innings {inn}, over {over + 1}, missed deliveries only: {runs} runs, "
            f"{wickets} wickets across {count} delivery records"
            for (inn, over), (runs, wickets, count) in list(buckets.items())[-5:]]


def _phase_summaries(window_deliveries: List[DeliveryEvent]) -> List[PhaseSummary]:
    buckets: Dict[Tuple[int, str], Dict[str, float]] = {}
    for delivery in window_deliveries:
        key = (delivery.innings, _phase_name(delivery.over))
        bucket = buckets.setdefault(
            key, {"runs": 0, "wickets": 0, "legal": 0, "boundaries": 0}
        )
        bucket["runs"] += delivery.runs_total
        bucket["wickets"] += 1 if delivery.is_wicket else 0
        bucket["legal"] += 1 if _is_legal(delivery) else 0
        bucket["boundaries"] += 1 if delivery.runs_batter in (4, 6) else 0

    summaries: List[PhaseSummary] = []
    for (innings, phase) in sorted(buckets.keys()):
        bucket = buckets[(innings, phase)]
        legal = int(bucket["legal"])
        summaries.append(
            PhaseSummary(
                name=f"Innings {innings} · {phase}",
                innings=innings,
                runs=int(bucket["runs"]),
                wickets=int(bucket["wickets"]),
                overs=_overs_from_legal_balls(legal),
                run_rate=round(bucket["runs"] * 6.0 / legal, 2) if legal else 0.0,
                boundaries=int(bucket["boundaries"]),
            )
        )
    return summaries


def _innings_summaries(
    match_info: dict,
    deliveries: List[DeliveryEvent],
    to_index: int,
    state_now: MatchState,
) -> List[InningsSummary]:
    meta = match_info.get("innings_meta") or []
    totals: Dict[int, Dict[str, float]] = {}
    batters: Dict[Tuple[int, str], Dict[str, float]] = {}
    bowlers: Dict[Tuple[int, str], Dict[str, float]] = {}

    for delivery in deliveries[:to_index]:
        total = totals.setdefault(delivery.innings, {"runs": 0, "wickets": 0, "legal": 0})
        total["runs"] += delivery.runs_total
        total["wickets"] += 1 if delivery.is_wicket else 0
        total["legal"] += 1 if _is_legal(delivery) else 0

        bat = batters.setdefault((delivery.innings, delivery.batter), {"runs": 0, "balls": 0})
        bat["runs"] += delivery.runs_batter
        bat["balls"] += 1 if delivery.extra_type != "wides" else 0

        bowl = bowlers.setdefault(
            (delivery.innings, delivery.bowler), {"wickets": 0, "runs": 0, "legal": 0}
        )
        bowl["runs"] += delivery.runs_total if delivery.extra_type not in ("byes", "legbyes") else delivery.runs_batter
        bowl["legal"] += 1 if _is_legal(delivery) else 0
        if delivery.is_wicket and delivery.dismissal_kind not in (
            "run out",
            "retired hurt",
            "obstructing the field",
        ):
            bowl["wickets"] += 1

    summaries: List[InningsSummary] = []
    for innings in sorted(totals.keys()):
        total = totals[innings]
        meta_entry = meta[innings - 1] if 0 < innings <= len(meta) else {}
        batting_team = str(meta_entry.get("team") or "")
        bowling_team = ""
        teams = match_info.get("teams") or []
        if batting_team and len(teams) >= 2:
            bowling_team = teams[0] if teams[1] == batting_team else teams[1]

        top_batters = sorted(
            (
                (name, stats)
                for (inn, name), stats in batters.items()
                if inn == innings
            ),
            key=lambda item: (-item[1]["runs"], -item[1]["balls"]),
        )[:3]
        top_bowlers = sorted(
            (
                (name, stats)
                for (inn, name), stats in bowlers.items()
                if inn == innings
            ),
            key=lambda item: (-item[1]["wickets"], item[1]["runs"]),
        )[:2]

        legal = int(total["legal"])
        summaries.append(
            InningsSummary(
                innings=innings,
                batting_team=batting_team,
                bowling_team=bowling_team,
                runs=int(total["runs"]),
                wickets=int(total["wickets"]),
                overs=_overs_from_legal_balls(legal),
                run_rate=round(total["runs"] * 6.0 / legal, 2) if legal else 0.0,
                target=meta_entry.get("target_runs"),
                finished=innings < state_now.current_innings or state_now.status == "COMPLETED",
                top_batters=[
                    f"{name} {int(stats['runs'])} off {int(stats['balls'])}"
                    for name, stats in top_batters
                ],
                top_bowlers=[
                    f"{name} {int(stats['wickets'])}/{int(stats['runs'])}"
                    for name, stats in top_bowlers
                ],
            )
        )
    return summaries


def _match_notes(state: MatchState, mode: CatchUpMode = "get_me_up_to_speed") -> List[str]:
    notes: List[str] = []
    rolling = state.rolling_stats
    # The 5-over window can reach back past a returning viewer's checkpoint, so
    # it is only offered when the whole match is in scope. The windowed phase
    # summaries already describe scoring since the checkpoint.
    if mode == "get_me_up_to_speed" and rolling and rolling.last_5_overs_runs:
        notes.append(
            f"Last 5 overs: {rolling.last_5_overs_runs} runs for "
            f"{rolling.last_5_overs_wickets} wickets (run rate {rolling.last_5_overs_run_rate})"
        )
    if mode == 'get_me_up_to_speed' and state.striker:
        notes.append(
            f"{state.striker.name} is on {state.striker.runs} off {state.striker.balls} "
            f"(strike rate {state.striker.strike_rate})"
        )
    if mode == 'get_me_up_to_speed' and state.current_bowler:
        notes.append(
            f"{state.current_bowler.name} has {state.current_bowler.overs} overs, "
            f"{state.current_bowler.runs} runs and {state.current_bowler.wickets} wickets"
        )
    if state.current_innings == 2 and state.target:
        notes.append(
            f"{state.batting_team} need {state.runs_needed} from {state.balls_remaining} "
            f"balls at a required rate of {state.rrr}"
        )
    return notes


def window_snapshot(match_info: dict, deliveries: List[DeliveryEvent], index: int) -> ScoreSnapshot:
    """Public helper: the deterministic snapshot at any replay index."""
    return snapshot(state_at(match_info, deliveries, index))


def describe_position(match_info: dict, deliveries: List[DeliveryEvent], index: int) -> str:
    return position_label(state_at(match_info, deliveries, index))
