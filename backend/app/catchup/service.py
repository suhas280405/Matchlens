"""Orchestration for Adaptive AI Match Catch-Up.

Match data -> context window -> ranked events -> Gemini -> validation -> card.
The same ranked events feed the Turning Point Explorer.
"""

import time
from datetime import datetime, timezone
from typing import Dict, List, Optional

from .ai import CatchUpAIService, fallback_narrative, validate_narrative
from .checkpoints import CheckpointStore
from .context import build_context
from .events import extract_events
from .models import (
    CatchUpCard,
    CatchUpMode,
    CatchUpNarrative,
    EventDetail,
    MatchEvent,
    ScoreSnapshot,
    TurningPoint,
)


# Manual, cached generation: the card is built when the viewer asks for it, and
# repeating the same request returns the stored card instead of paying for
# another model call. Turning points are cached per reference window so the
# ranked moments stay identical while the replay sits at the same position.
CARD_CACHE_SIZE = 32
EVENT_CACHE_SIZE = 64


def _remember(cache, key, value, size: int) -> None:
    cache[key] = value
    while len(cache) > size:
        cache.pop(next(iter(cache)))


def _equation(snapshot: ScoreSnapshot) -> str:
    if snapshot.target is None:
        return f"{snapshot.batting_team} {snapshot.runs}/{snapshot.wickets} at {snapshot.crr} an over"
    if snapshot.runs_needed == 0:
        return f"{snapshot.batting_team} completed the chase of {snapshot.target}"
    return (
        f"{snapshot.batting_team} need {snapshot.runs_needed} from "
        f"{snapshot.balls_remaining} balls (required rate {snapshot.rrr})"
    )


class CatchUpService:
    def __init__(
        self,
        checkpoints: Optional[CheckpointStore] = None,
        ai: Optional[CatchUpAIService] = None,
    ):
        self.checkpoints = checkpoints if checkpoints is not None else CheckpointStore()
        self.ai = ai if ai is not None else CatchUpAIService()
        self._card_cache: Dict[tuple, CatchUpCard] = {}
        self._event_cache: Dict[tuple, List[MatchEvent]] = {}

    # ---------------------------------------------------------------- cards
    async def build_card(
        self,
        feed,
        mode: CatchUpMode = "get_me_up_to_speed",
        checkpoint_id: Optional[str] = None,
        viewer_key: str = "demo",
        from_index: Optional[int] = None,
        to_index: Optional[int] = None,
        refresh: bool = False,
    ) -> CatchUpCard:
        """Build (or return the cached) catch-up card.

        ``from_index``/``to_index`` are the explicit reference window: where the
        viewer wants the catch-up to start and where they stopped watching. When
        they are omitted the window runs from the saved checkpoint (or the start
        of the match) to the current replay position. ``refresh`` is the manual
        refresh button: it bypasses the cache and spends a model call.
        """
        started = time.perf_counter()
        checkpoint = None
        note = ""
        window_start = 0 if from_index is None else max(0, from_index)
        window_end = feed.current_index if to_index is None else min(feed.current_index, max(0, to_index))

        if mode == "since_last_checked" and from_index is None:
            checkpoint = (
                self.checkpoints.get(checkpoint_id, viewer_key)
                if checkpoint_id
                else self.checkpoints.latest(feed.match_id, viewer_key)
            )
            if checkpoint is None:
                note = (
                    "No saved checkpoint for this match yet, so this covers the "
                    "whole match so far."
                )
            elif checkpoint.match_id != feed.match_id:
                note = (
                    "That checkpoint belongs to a different match, so this covers "
                    "the whole match so far."
                )
                checkpoint = None
            else:
                window_start = checkpoint.delivery_index
                if window_start > window_end:
                    note = ("The replay is before your saved checkpoint. Resume past it "
                            "to catch up, or explicitly save a new checkpoint.")
                    window_start = window_end
                elif window_start == window_end:
                    note = (
                        f"Your checkpoint is at {checkpoint.position}, which is where "
                        "the replay already sits, so nothing new has happened yet."
                    )
                    window_start = window_end
        elif mode == "since_last_checked" and checkpoint_id:
            checkpoint = self.checkpoints.get(checkpoint_id, viewer_key)

        cache_key = (
            feed.match_id,
            mode,
            window_start,
            window_end,
            checkpoint.checkpoint_id if checkpoint else "",
            len(feed.deliveries),
        )
        if not refresh:
            cached = self._card_cache.get(cache_key)
            if cached is not None:
                # Report the time spent serving the hit, not the original build
                # time, so the card can show that nothing was regenerated.
                served = int((time.perf_counter() - started) * 1000)
                return cached.model_copy(update={"latency_ms": served})

        context = build_context(
            feed.match_info,
            feed.deliveries,
            from_index=window_start,
            to_index=window_end,
            mode=mode,
            checkpoint=checkpoint,
            current_state=feed.get_current_state() if window_end == feed.current_index else None,
        )

        if context.window.is_empty:
            narrative = fallback_narrative(context)
            if checkpoint and checkpoint.delivery_index > window_end:
                narrative.headline = "Replay is before your saved checkpoint"
                narrative.summary = note
            validation = validate_narrative(narrative, context)
        else:
            narrative, validation = await self.ai.synthesize(context)
        # Gemini selects from Python candidates; preserve that selection/order.
        by_id = {event.event_id: event for event in context.events}
        selected = [by_id[m.event_id] for m in narrative.key_moments
                    if m.event_id in by_id and by_id[m.event_id].kind != 'innings_break']
        candidates = selected if selected else context.events
        unique = []
        seen_deliveries = set()
        for event in candidates:
            if event.delivery_index not in seen_deliveries:
                unique.append(event)
                seen_deliveries.add(event.delivery_index)
        turning_points = self._turning_points(unique, limit=3)
        self._merge_ai_explanations(turning_points, narrative)

        card = CatchUpCard(
            match_id=feed.match_id,
            mode=mode,
            generated_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
            window=context.window,
            state_before=context.state_before,
            state_now=context.state_now,
            narrative=narrative,
            validation=validation,
            turning_points=turning_points,
            checkpoint=checkpoint,
            note=note,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
        _remember(self._card_cache, cache_key, card, CARD_CACHE_SIZE)
        return card

    # ------------------------------------------------------- turning points
    def turning_points(
        self,
        feed,
        limit: int = 5,
        from_index: int = 0,
        to_index: Optional[int] = None,
    ) -> List[TurningPoint]:
        # Rank the full pool first: the explorer skips innings breaks, so
        # limiting before that filter would return fewer points than asked.
        events = self._events(feed, from_index, to_index)
        return self._turning_points(events, limit=limit)

    def turning_point(
        self,
        feed,
        event_id: str,
        from_index: int = 0,
        to_index: Optional[int] = None,
    ) -> Optional[EventDetail]:
        for event in self._events(feed, from_index, to_index):
            if event.event_id == event_id:
                return self._detail(event)
        return None

    def _events(
        self, feed, from_index: int, to_index: Optional[int]
    ) -> List[MatchEvent]:
        """Ranked events for a reference window, cached so they do not churn."""
        end = feed.current_index if to_index is None else to_index
        key = (feed.match_id, from_index, end, len(feed.deliveries))
        cached = self._event_cache.get(key)
        if cached is not None:
            return cached
        events = extract_events(feed.match_info, feed.deliveries, from_index, end)
        _remember(self._event_cache, key, events, EVENT_CACHE_SIZE)
        return events

    # ------------------------------------------------------------- helpers
    @staticmethod
    def _turning_points(
        events: List[MatchEvent], limit: int = 3
    ) -> List[TurningPoint]:
        points: List[TurningPoint] = []
        # The innings break is narrative context, not a navigable turning point.
        playable = [event for event in events if event.kind != "innings_break"]
        for event in playable[: max(0, limit)]:
            before_pressure = event.score_before.pressure_index
            after_pressure = event.score_after.pressure_index
            delta = (
                after_pressure - before_pressure
                if before_pressure is not None and after_pressure is not None
                else 0
            )
            points.append(
                TurningPoint(
                    event=event,
                    why_it_mattered=event.narrative_hint,
                    pressure_delta=delta,
                    navigation={
                        "delivery_index": event.delivery_index,
                        "innings": event.innings,
                        "over": event.over,
                        "ball": event.ball,
                    },
                )
            )
        return points

    @staticmethod
    def _merge_ai_explanations(
        turning_points: List[TurningPoint], narrative: CatchUpNarrative
    ) -> None:
        explanations = {
            moment.event_id: moment.why_it_mattered
            for moment in narrative.key_moments
            if moment.why_it_mattered
        }
        for point in turning_points:
            if point.event.event_id in explanations:
                point.why_it_mattered = explanations[point.event.event_id]

    @staticmethod
    def _detail(event: MatchEvent) -> EventDetail:
        before = event.score_before
        after = event.score_after
        delta = (
            after.pressure_index - before.pressure_index
            if before.pressure_index is not None and after.pressure_index is not None
            else 0
        )
        return EventDetail(
            event=event,
            why_it_mattered=event.narrative_hint,
            pressure_delta=delta,
            navigation={
                "delivery_index": event.delivery_index,
                "innings": event.innings,
                "over": event.over,
                "ball": event.ball,
            },
            equation_before=_equation(before),
            equation_after=_equation(after),
            stats={
                "runs_before": before.runs,
                "wickets_before": before.wickets,
                "overs_before": before.overs,
                "crr_before": before.crr,
                "rrr_before": before.rrr,
                "runs_needed_before": before.runs_needed,
                "balls_remaining_before": before.balls_remaining,
                "runs_after": after.runs,
                "wickets_after": after.wickets,
                "overs_after": after.overs,
                "crr_after": after.crr,
                "rrr_after": after.rrr,
                "runs_needed_after": after.runs_needed,
                "balls_remaining_after": after.balls_remaining,
                "pressure_before": before.pressure_index,
                "pressure_after": after.pressure_index,
                "impact": event.impact,
            },
        )
