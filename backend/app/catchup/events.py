"""Deterministic event extraction and ranking.



This module never calls an LLM. It walks the replay with the existing

``MatchStateTracker`` so every candidate moment carries verified before/after

statistics, then scores candidates so the UI (and Gemini) can rank them.

"""



from typing import List, Optional



from ..engine.models import DeliveryEvent, MatchState

from ..engine.state_tracker import MatchStateTracker

from .models import MatchEvent, ScoreSnapshot



# Pressure index constants. This mirrors the documented heuristic already used

# by the frontend (frontend/src/lib/matchView.js): an uncalibrated 0-100

# indicator, never a win probability.

PRESSURE_RRR_CEILING = 15.0

PRESSURE_CRR_CEILING = 12.0



OVER_SURGE_RUNS = 15

PRESSURE_SWING_RRR_DELTA = 3.0



IMPACT_BASE = {

    "innings_break": 44.0,

    "wicket": 52.0,

    "six": 30.0,

    "four": 18.0,

    "over_surge": 38.0,

    "wicket_cluster": 50.0,

    "maiden_over": 28.0,

    "milestone": 26.0,

    "pressure_swing": 36.0,

    "match_end": 72.0,

}





def _clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:

    return max(low, min(high, value))





def pressure_index(state: MatchState) -> Optional[int]:

    """Uncalibrated 0-100 pressure indicator, identical formula to the UI."""

    if state.status == "COMPLETED":

        if not state.winner or state.winner == "Tied":

            return 100

        return 0 if state.winner == state.batting_team else 100



    wickets = _clamp(state.wickets / 10.0)

    limit_balls = max(1, int(round(state.overs_limit * 6)))



    if state.current_innings == 2 and state.target:

        balls_remaining = max(0, state.balls_remaining)

        demand = _clamp((state.rrr or 0.0) / PRESSURE_RRR_CEILING)

        lateness = _clamp(1.0 - balls_remaining / limit_balls)

        return int(round(100 * (0.6 * demand + 0.25 * wickets + 0.15 * lateness)))



    # First innings: scoring tempo, resources lost, and how deep the innings is.

    demand = _clamp((state.crr or 0.0) / PRESSURE_CRR_CEILING)

    progress = _clamp(state.legal_balls_bowled / limit_balls)

    return int(round(100 * (0.6 * demand + 0.25 * wickets + 0.15 * progress)))





def position_label(state: MatchState) -> str:

    """A factual, human-readable position used as a window boundary."""

    team = state.batting_team or f"Innings {state.current_innings}"

    if state.legal_balls_bowled == 0 and state.runs == 0:

        return f"{team} innings, start"

    return f"{team} {state.runs}/{state.wickets} ({state.overs_completed} ov)"





def snapshot(state: MatchState) -> ScoreSnapshot:

    return ScoreSnapshot(

        innings=state.current_innings,

        batting_team=state.batting_team,

        bowling_team=state.bowling_team,

        runs=state.runs,

        wickets=state.wickets,

        overs=state.overs_completed,

        legal_balls=state.legal_balls_bowled,

        balls_remaining=state.balls_remaining,

        crr=state.crr,

        target=state.target,

        runs_needed=state.runs_needed,

        rrr=state.rrr,

        pressure_index=pressure_index(state),

        label=position_label(state),

    )





def impact_label(impact: float) -> str:

    if impact >= 80:

        return "Decisive"

    if impact >= 60:

        return "High"

    if impact >= 40:

        return "Medium"

    return "Low"





def state_at(match_info: dict, deliveries: List[DeliveryEvent], index: int) -> MatchState:

    """State after replaying ``index`` deliveries (without mutating the feed)."""

    index = max(0, min(index, len(deliveries)))

    tracker = MatchStateTracker(match_info)

    for delivery in deliveries[:index]:

        tracker.process_delivery(delivery)

    if index >= len(deliveries) and len(deliveries) > 0:

        tracker.finalize(match_info.get("outcome") or {})

    return tracker.get_match_state()





def _impact(kind: str, before: ScoreSnapshot, after: ScoreSnapshot, extra: float = 0.0) -> float:

    base = IMPACT_BASE.get(kind, 20.0)

    delta = 0.0

    if before.pressure_index is not None and after.pressure_index is not None:

        delta = min(30.0, abs(after.pressure_index - before.pressure_index) * 0.9)

    return round(min(100.0, base + delta + extra), 1)





def extract_events(

    match_info: dict,

    deliveries: List[DeliveryEvent],

    from_index: int = 0,

    to_index: Optional[int] = None,

    limit: Optional[int] = None,

) -> List[MatchEvent]:

    """Rank the notable moments in ``deliveries[from_index:to_index]``.



    Candidates are delivery-level (wicket, six, four, milestone) and over-level

    (surge, collapse, maiden, required-rate swing) plus the innings break and

    the finish. Ranking is impact desc, then most recent first.

    """

    total = len(deliveries)

    to_index = total if to_index is None else max(0, min(to_index, total))

    from_index = max(0, min(from_index, to_index))



    tracker = MatchStateTracker(match_info)

    for delivery in deliveries[:from_index]:

        tracker.process_delivery(delivery)



    events: List[MatchEvent] = []

    over_key = None

    over_start = None

    for index in range(from_index, to_index):

        delivery = deliveries[index]

        before_state = tracker.get_match_state()

        tracker.process_delivery(delivery)

        after_state = tracker.get_match_state()

        key = (delivery.innings, delivery.over)

        if key != over_key:

            over_key = key

            over_start = snapshot(before_state)

            if before_state.current_innings != delivery.innings:

                # The first chase delivery also transitions the tracker innings.

                over_start = snapshot(after_state).model_copy(update={

                    "runs": 0, "wickets": 0, "overs": 0.0, "legal_balls": 0,

                    "balls_remaining": int(after_state.overs_limit * 6),

                    "runs_needed": after_state.target,

                    "rrr": after_state.target / after_state.overs_limit if after_state.target else None,

                    "crr": 0.0,

                    "label": f"{after_state.batting_team} innings, start",

                })

                start_state = after_state.model_copy(update={

                    "runs": 0, "wickets": 0, "legal_balls_bowled": 0,

                    "balls_remaining": over_start.balls_remaining, "rrr": over_start.rrr,

                })

                over_start.pressure_index = pressure_index(start_state)

        delivery_events = _delivery_events(delivery, index, before_state, after_state, over_start)
        for event in delivery_events:
            if event.kind == "wicket_cluster":
                dismissed = [d.player_dismissed or d.batter
                             for d in deliveries[from_index:index + 1]
                             if d.innings == delivery.innings and d.over == delivery.over
                             and d.is_wicket]
                event.players = list(dict.fromkeys(event.players + dismissed))
                event.narrative_hint += " Dismissed batters: " + ", ".join(dismissed) + "."
        events.extend(delivery_events)



    finished_inside_window = any(event.kind == "match_end" for event in events)

    if not finished_inside_window and to_index >= total and total > 0:

        settled = state_at(match_info, deliveries, total)

        tracker_after_window = MatchStateTracker(match_info)

        for delivery in deliveries[:to_index]:

            tracker_after_window.process_delivery(delivery)

        tracker_after_window.finalize(match_info.get("outcome") or {})

        final_state = tracker_after_window.get_match_state()

        if final_state.status == "COMPLETED" and to_index > from_index:

            before_state = state_at(match_info, deliveries, to_index - 1)

            before_snapshot = snapshot(before_state)

            after_snapshot = snapshot(settled)

            events.append(

                MatchEvent(

                    event_id=f"match_end-{to_index - 1}",

                    kind="match_end",

                    label=_finish_label(final_state),

                    innings=final_state.current_innings,

                    over=deliveries[to_index - 1].over,

                    ball=deliveries[to_index - 1].ball,

                    delivery_index=to_index - 1,

                    score_before=before_snapshot,

                    score_after=after_snapshot,

                    batter=deliveries[to_index - 1].batter,

                    bowler=deliveries[to_index - 1].bowler,

                    impact=_impact("match_end", before_snapshot, after_snapshot),

                    impact_label=impact_label(_impact("match_end", before_snapshot, after_snapshot)),

                    narrative_hint=(

                        f"The replay finished at {after_snapshot.label}. "

                        f"Result: {final_state.winner or 'no result'}."

                    ),

                )

            )



    # An over aggregate that began before the checkpoint would retell watched

    # deliveries. Keep individual missed events; omit that partial over's aggregate.

    if from_index > 0 and from_index < total:

        previous = deliveries[from_index - 1]

        first = deliveries[from_index]

        if (previous.innings, previous.over) == (first.innings, first.over):

            aggregates = {"over_surge", "wicket_cluster", "maiden_over", "pressure_swing"}

            events = [e for e in events if not (

                e.kind in aggregates and (e.innings, e.over) == (first.innings, first.over))]

    events.sort(key=lambda event: (-event.impact, -event.delivery_index))

    if limit is not None:

        events = events[: max(0, limit)]

    return events





def _finish_label(state: MatchState) -> str:

    if state.winner and state.winner != "Tied":

        return f"Match complete: {state.winner} win"

    if state.winner == "Tied":

        return "Match complete: scores level"

    return "Match complete"





def _delivery_events(

    delivery: DeliveryEvent,

    index: int,

    before: MatchState,

    after: MatchState,

    over_start: Optional[ScoreSnapshot] = None,

) -> List[MatchEvent]:

    events: List[MatchEvent] = []

    before_snapshot = snapshot(before)

    after_snapshot = snapshot(after)



    legal_number = before.legal_balls_bowled % 6 + 1 if before.current_innings == delivery.innings else 1

    delivery_position = f"{delivery.over}.{legal_number}"

    if delivery.extra_type in ("wides", "noballs"):

        delivery_position += " wd" if delivery.extra_type == "wides" else " nb"



    ball_position = delivery_position

    def add(

        kind: str,

        label: str,

        hint: str,

        extra: float = 0.0,

        players: Optional[List[str]] = None,

    ) -> None:

        impact = _impact(kind, before_snapshot, after_snapshot, extra)

        events.append(

            MatchEvent(

                event_id=f"{kind}-{index}",

                kind=kind,

                label=label,

                innings=delivery.innings,

                over=delivery.over,

                ball=delivery.ball,

                delivery_index=index,

                score_before=before_snapshot,

                score_after=after_snapshot,

                batter=delivery.batter,

                bowler=delivery.bowler,

                runs=(after_snapshot.runs - before_snapshot.runs) if kind in {"over_surge", "wicket_cluster", "maiden_over", "pressure_swing"} else delivery.runs_total,

                is_wicket=delivery.is_wicket,

                players=players or [],

                impact=impact,

                impact_label=impact_label(impact),

                narrative_hint=hint,

                position_label=delivery_position,

            )

        )



    if delivery.innings == 2 and before.current_innings == 1:

        add(

            "innings_break",

            f"Innings break: {before.batting_team} posted {before.runs}/{before.wickets}",

            (

                f"{before.batting_team} finished their innings on {before.runs}/{before.wickets} "

                f"in {before.overs_completed} overs. {after.batting_team} need {after.target} "

                f"to win from {after.balls_remaining} balls."

            ),

        )



    if delivery.is_wicket:

        dismissed = delivery.player_dismissed or delivery.batter

        add(

            "wicket",

            f"Wicket: {dismissed} ({delivery.dismissal_kind})",

            (

                f"At {delivery_position}: {delivery.bowler} dismissed "

                f"{dismissed} ({delivery.dismissal_kind}). {after.batting_team} went from "

                f"{before.runs}/{before.wickets} to {after.runs}/{after.wickets}."

            ),

            players=[dismissed, delivery.bowler],

        )

    elif delivery.runs_batter == 6:

        add(

            "six",

            f"Six: {delivery.batter} off {delivery.bowler}",

            (

                f"At {delivery_position}: {delivery.batter} hit {delivery.bowler} "

                f"for six. {after.batting_team} moved to {after.runs}/{after.wickets}."

            ),

            players=[delivery.batter, delivery.bowler],

        )

    elif delivery.runs_batter == 4:

        add(

            "four",

            f"Four: {delivery.batter} off {delivery.bowler}",

            (

                f"At {delivery_position}: {delivery.batter} hit {delivery.bowler} "

                f"for four. {after.batting_team} moved to {after.runs}/{after.wickets}."

            ),

            players=[delivery.batter, delivery.bowler],

        )



    legal_ball = after.legal_balls_bowled > before.legal_balls_bowled

    over_complete = (

        legal_ball

        and after.legal_balls_bowled % 6 == 0

        and after.recent_overs

        and after.recent_overs[-1].over_num == delivery.over

        and after.current_innings == delivery.innings

    )

    if over_complete:

        over = after.recent_overs[-1]

        over_label = f"Over {over.over_num + 1}"

        delivery_position = over_label

        before_snapshot = over_start or before_snapshot

        start_runs, start_wickets = before_snapshot.runs, before_snapshot.wickets

        if over.runs >= OVER_SURGE_RUNS:

            add(

                "over_surge",

                f"{over_label}: {over.runs} team runs",

                (

                    f"{over_label} yielded {over.runs} team runs. {after.batting_team} "

                    f"moved from {start_runs}/{start_wickets} to {after.runs}/{after.wickets}."

                ),

                extra=min(20.0, (over.runs - OVER_SURGE_RUNS) * 2.0),

                players=[over.bowler],

            )

        elif over.wickets >= 2:

            add(

                "wicket_cluster",

                f"{over_label}: {over.wickets} wickets",

                (

                    f"{over.wickets} wickets fell in {over_label.lower()}. "

                    f"{after.batting_team} slipped from {start_runs}/{start_wickets} to "

                    f"{after.runs}/{after.wickets}."

                ),

                players=[over.bowler],

            )

        elif over.runs == 0:

            add(

                "maiden_over",

                f"{over_label}: maiden from {over.bowler}",

                (

                    f"{over.bowler} conceded nothing in {over_label.lower()}. "

                    f"{after.batting_team} stayed on {after.runs}/{after.wickets}."

                ),

                players=[over.bowler],

            )

        elif (

            before_snapshot.innings == 2

            and after.current_innings == 2

            and before_snapshot.rrr is not None

            and after.rrr is not None

            and after.rrr - before_snapshot.rrr >= PRESSURE_SWING_RRR_DELTA

        ):

            add(

                "pressure_swing",

                f"{over_label}: required rate up to {after.rrr}",

                (

                    f"The required run rate climbed from {before_snapshot.rrr} to {after.rrr} across "

                    f"{over_label.lower()}. {after.batting_team} need {after.runs_needed} from "

                    f"{after.balls_remaining} balls."

                ),

            )



    before_snapshot = snapshot(before)

    if not delivery.is_wicket:

        batter_before = before.all_batters.get(delivery.batter)

        batter_after = after.all_batters.get(delivery.batter)

        runs_before = batter_before.runs if batter_before else 0

        runs_after = batter_after.runs if batter_after else 0

        balls_after = batter_after.balls if batter_after else 0

        for mark in (100, 50):

            if runs_before < mark <= runs_after:

                add(

                    "milestone",

                    f"{delivery.batter} reaches {mark}",

                    (

                        f"{delivery.batter} reached {mark} off {balls_after} balls. "

                        f"{after.batting_team} are {after.runs}/{after.wickets} after "

                        f"{after.overs_completed} overs."

                    ),

                    players=[delivery.batter],

                )

                break



    if before.status != "COMPLETED" and after.status == "COMPLETED":

        add(

            "match_end",

            _finish_label(after),

            (

                f"The replay finished at {after_snapshot.label}. "

                f"Result: {after.winner or 'no result'}."

            ),

        )



    return events

