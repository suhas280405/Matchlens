"""Gemini narrative layer with deterministic validation.

The model is only allowed to *select and explain* among the events and numbers
already produced by Python. Every response is checked before it leaves this
module: unknown event ids are rejected and any number that is not present in the
supplied context fails validation, in which case a fact-only fallback narrative
is returned instead.
"""

import asyncio
import json
import os
import re
from typing import List, Optional, Set, Tuple

from ..config import (
    CATCHUP_GEMINI_FALLBACK_MODEL,
    CATCHUP_GEMINI_MODEL,
    CATCHUP_GEMINI_TIMEOUT_SECONDS,
    GEMINI_API_KEY,
)
from .models import (
    CatchUpNarrative,
    KeyMoment,
    MatchContext,
    NarrativeValidation,
    ScoreSnapshot,
)

NUMBER_RE = re.compile(r"\d+(?:\.\d+)?")
FENCE_RE = re.compile(r"^```[a-zA-Z]*\s*|\s*```$")
MAX_ISSUES = 8

SYSTEM_PROMPT = """
You are MatchLens Catch-Up AI, a cricket companion for viewers who missed part of a live match.

You receive a JSON context that Python has already calculated. Treat it as the complete truth.

HARD RULES
1. Use ONLY facts in the context. Never invent players, scores, events, history or statistics.
2. Every number you write must already appear in the context. Do not calculate new numbers.
3. For key_moments, use the exact "event_id" strings from context.events. Never invent an event id.
   Each why_it_mattered must use only that event's players, numbers and before/after snapshots.
   Keep overall player figures and the current equation in the summary or tactical_note.
   Write bowling figures as "3 wickets for 10 runs", not "3/10"; reserve slash notation for team scores.
4. Explain WHY a moment mattered using its before/after snapshots; do not merely restate the score.
5. Keep the tone broadcast-like and calm: no hype, no emoji, no markdown.
6. respect the requested mode:
   - get_me_up_to_speed: explain how the match reached its current state.
   - since_last_checked: narrate ONLY interval_evidence, from the saved position (exclusive) to now (inclusive).
     background_at_departure and current_equation are orientation, NOT missed events.
     Allow at most one short orientation sentence, clearly anchored to the saved position.
     Never describe how an earlier innings, powerplay, partnership or player performance unfolded
     unless it appears in interval_evidence. No prior history or outside knowledge.
     Progression bullets and key_moments must describe missed play only.
     Recent-over entries may be partial: never describe their totals as full-over totals.
     For an interval crossing innings, describe the transition only if it is supplied as an event.

Return JSON with exactly these keys:
{
  "headline": "one line, at most 90 characters",
  "summary": "2-4 sentences of story",
  "progression": ["3 to 5 short factual bullets describing how the innings progressed"],
  "key_moments": [{"event_id": "from context.events", "why_it_mattered": "one or two sentences"}],
  "tactical_note": "one sentence on the current equation or matchup"
}
""".strip()


def _collect_numbers(value, values: Set[float]) -> None:
    if isinstance(value, bool):
        return
    if isinstance(value, (int, float)):
        values.add(float(value))
        return
    if isinstance(value, str):
        for token in NUMBER_RE.findall(value):
            try:
                values.add(float(token))
            except ValueError:
                continue
        return
    if isinstance(value, dict):
        for item in value.values():
            _collect_numbers(item, values)
        return
    if isinstance(value, (list, tuple, set)):
        for item in value:
            _collect_numbers(item, values)


def _compact_snapshot(snapshot: ScoreSnapshot) -> dict:
    return {
        "score": f"{snapshot.batting_team} {snapshot.runs}/{snapshot.wickets}",
        "overs": snapshot.overs,
        "target": snapshot.target,
        "runs_needed": snapshot.runs_needed,
        "balls_remaining": snapshot.balls_remaining,
        "crr": snapshot.crr,
        "rrr": snapshot.rrr,
        "pressure_index": snapshot.pressure_index,
    }


def prompt_payload(context: MatchContext) -> dict:
    """Compact, fact-only view of the context sent to the model.

    The full context (with both snapshots on every event) is several times
    larger and makes generation slow enough to risk truncated JSON.
    """
    payload = {
        "match": {
            "teams": f"{context.team1} vs {context.team2}",
            "venue": context.venue,
            "date": context.match_date,
            "season": context.season,
            "status": context.status,
            "winner": context.winner,
        },
        "mode": context.mode,
        "window": {
            "from": context.window.from_label,
            "to": context.window.to_label,
            "deliveries": context.window.deliveries_covered,
            "overs": context.window.overs_covered,
        },
        "state_before": _compact_snapshot(context.state_before),
        "state_now": _compact_snapshot(context.state_now),
        "innings": [summary.model_dump(mode="json") for summary in context.innings_summaries],
        "phases": [phase.model_dump(mode="json") for phase in context.phase_summaries],
        "recent_overs": context.recent_overs,
        "current_notes": context.match_notes,
        "events": [
            {
                "event_id": event.event_id,
                "kind": event.kind,
                "players": list(set(event.players + [event.batter, event.bowler])),
                "label": event.label,
                "innings": event.innings,
                "over": event.over + 1,
                "ball": event.ball,
                "before": (
                    f"{event.score_before.batting_team} {event.score_before.runs}/"
                    f"{event.score_before.wickets} ({event.score_before.overs} ov)"
                ),
                "after": (
                    f"{event.score_after.batting_team} {event.score_after.runs}/"
                    f"{event.score_after.wickets} ({event.score_after.overs} ov)"
                ),
                "runs": event.runs,
                "wicket": event.is_wicket,
                "impact": event.impact,
                "fact": event.narrative_hint,
            }
            for event in context.events
        ],
    }
    if context.mode == "since_last_checked":
        payload["background_at_departure"] = payload.pop("state_before")
        payload["current_equation"] = payload.pop("state_now")
        payload["interval_evidence"] = {
            "phases": payload.pop("phases"),
            "recent_overs": payload.pop("recent_overs"),
        }
        # Events remain top-level so their exact IDs use the same schema in both modes.
        payload["interval_evidence"]["event_ids"] = [e.event_id for e in context.events]
        payload.pop("innings", None)
    return payload



def number_whitelist(context: MatchContext) -> Set[float]:
    values: Set[float] = set()
    _collect_numbers(context.model_dump(mode="json"), values)
    # The compact prompt view is derived from the same facts; its formatting
    # (for example "over": over + 1) is legitimate for the model to repeat.
    _collect_numbers(prompt_payload(context), values)
    return values


def _number_allowed(token: str, values: Set[float]) -> bool:
    try:
        number = float(token)
    except ValueError:
        return True
    # Single digits are ordinary counts ("2 wickets") and carry no factual risk.
    if number.is_integer() and 0 <= number <= 9:
        return True
    for known in values:
        if abs(known - number) <= max(0.05, abs(known) * 0.01):
            return True
    return False


def _bowling_figure_spans(text: str, context: MatchContext) -> Set[Tuple[int, int]]:
    """Recognize recorded wickets/runs only when attributed to that bowler.

    Team scores use runs/wickets, whereas innings.top_bowlers uses the reverse
    order. Do not whitelist the pair globally: that would accept an invented
    team score or another bowler's figures using the same two numbers.
    """
    spans = set()
    for innings in context.innings_summaries:
        for entry in innings.top_bowlers:
            match = re.fullmatch(r"(.+) (\d+/\d+)", entry)
            if not match:
                continue
            name, figure = match.groups()
            pattern = (
                r"(?<!\w)" + re.escape(name)
                + r"(?:['’]s)?\s+(?:(?:has|had|with|returned|took|figures|of)\s+)*"
                + r"(?P<figure>" + re.escape(figure) + r")(?![\d/])"
            )
            spans.update(m.span("figure") for m in re.finditer(pattern, text, re.I))
    return spans


def validate_narrative(
    narrative: CatchUpNarrative, context: MatchContext
) -> NarrativeValidation:
    issues: List[str] = []
    event_ids = {event.event_id for event in context.events}

    if not narrative.headline.strip():
        issues.append("headline is empty")
    elif len(narrative.headline) > 180:
        issues.append("headline is longer than 180 characters")

    if len(narrative.summary.strip()) < 20:
        issues.append("summary is missing or too short")

    if len(narrative.progression) > 6:
        issues.append("progression has more than 6 bullets")

    if context.events and not narrative.key_moments:
        issues.append("no key moment was selected from the provided events")

    seen_ids: Set[str] = set()
    for moment in narrative.key_moments:
        if moment.event_id not in event_ids:
            issues.append(f"unknown event_id '{moment.event_id}'")
        elif moment.event_id in seen_ids:
            issues.append(f"duplicate event_id '{moment.event_id}'")
        else:
            seen_ids.add(moment.event_id)

    # Validate explanations against their own event, not unrelated match facts.
    known_players = {name for e in context.events for name in
                     (e.players + [e.batter, e.bowler]) if name}
    events_by_id = {e.event_id: e for e in context.events}
    for moment in narrative.key_moments:
        event = events_by_id.get(moment.event_id)
        if event is None:
            continue
        if not moment.why_it_mattered.strip():
            issues.append(f"empty explanation for {moment.event_id}")
        allowed_players = set(event.players + [event.batter, event.bowler])
        for name in known_players - allowed_players:
            if re.search(r"(?<!\w)" + re.escape(name) + r"(?!\w)", moment.why_it_mattered, re.I):
                issues.append(f"wrong player attribution for {moment.event_id}: {name}")
        local_numbers = set()
        _collect_numbers(event.model_dump(mode="json"), local_numbers)
        local_numbers.add(float(event.over + 1))
        for token in NUMBER_RE.findall(moment.why_it_mattered):
            if float(token) not in local_numbers:
                issues.append(f"number outside event {moment.event_id}: {token}")

    values = number_whitelist(context)
    texts = [narrative.headline, narrative.summary, narrative.tactical_note]
    texts.extend(narrative.progression)
    texts.extend(moment.why_it_mattered for moment in narrative.key_moments)
    for text in texts:
        for token in NUMBER_RE.findall(text or ""):
            if not _number_allowed(token, values):
                issues.append(f"unverified number '{token}'")

    # Scores and targets are relations: mere number presence cannot verify them.
    scores = {(x.runs, x.wickets) for x in [context.state_before, context.state_now]}
    scores.update((x.runs, x.wickets) for e in context.events
                  for x in (e.score_before, e.score_after))
    for text in texts:
        bowling_spans = _bowling_figure_spans(text, context)
        for match in re.finditer(r"\b(\d+)/(\d+)\b", text):
            runs, wickets = match.groups()
            if match.span() not in bowling_spans and (int(runs), int(wickets)) not in scores:
                issues.append(f"unverified score pair {runs}/{wickets}")
        for target in re.findall(r"(?:target of|chasing|chase of|chase)\s+(\d+)", text, re.I):
            if context.state_now.target is not None and int(target) != context.state_now.target:
                issues.append(f"wrong chase target {target}")

    unique: List[str] = []
    for issue in issues:
        if issue not in unique:
            unique.append(issue)

    return NarrativeValidation(passed=not unique, source="fallback", issues=unique[:MAX_ISSUES])


def _equation(snapshot: ScoreSnapshot) -> str:
    if snapshot.target is None:
        return f"{snapshot.batting_team} are scoring at {snapshot.crr} an over."
    if snapshot.runs_needed == 0:
        return f"{snapshot.batting_team} completed the chase of {snapshot.target}."
    return (
        f"Chasing {snapshot.target}, {snapshot.batting_team} need {snapshot.runs_needed} "
        f"from {snapshot.balls_remaining} balls at a required rate of {snapshot.rrr}."
    )


def fallback_narrative(context: MatchContext) -> CatchUpNarrative:
    """Fact-only narrative built exclusively from the deterministic context."""
    now = context.state_now
    before = context.state_before

    if context.window.is_empty:
        return CatchUpNarrative(
            headline="You are already up to date",
            summary=f"The replay has not moved past {now.label}.",
            progression=[now.label],
            key_moments=[],
            tactical_note=_equation(now),
        )

    if context.mode == "since_last_checked":
        headline = f"Since you last checked: {now.batting_team} {now.runs}/{now.wickets}"
        summary = (
            f"You last checked at {before.label}. Since then the match has moved to "
            f"{now.label}. {_equation(now)}"
        )
    else:
        headline = f"{now.batting_team} {now.runs}/{now.wickets} after {now.overs} overs"
        innings_lines = [
            f"{summary.batting_team} reached {summary.runs}/{summary.wickets} in "
            f"{summary.overs} overs"
            for summary in context.innings_summaries
        ]
        summary = (
            ("; ".join(innings_lines) + ". " if innings_lines else "")
            + _equation(now)
        )

    progression = [
        f"{phase.name}: {phase.runs} runs for {phase.wickets} wicket(s) "
        f"at {phase.run_rate} an over"
        for phase in context.phase_summaries[:4]
    ]
    progression.append(
        f"This window covers {context.window.deliveries_covered} deliveries "
        f"across {context.window.overs_covered} overs."
    )

    key_moments = [
        KeyMoment(event_id=event.event_id, why_it_mattered=event.narrative_hint)
        for event in context.events[:3]
    ]

    return CatchUpNarrative(
        headline=headline,
        summary=summary,
        progression=progression,
        key_moments=key_moments,
        tactical_note=" ".join(context.match_notes[:3]),
    )


class CatchUpAIService:
    """Thin Gemini wrapper; falls back to deterministic writing on any failure."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        model_name: Optional[str] = None,
    ):
        self.api_key = (
            api_key
            if api_key is not None
            else (GEMINI_API_KEY or os.getenv("GEMINI_API_KEY", ""))
        )
        self.model_name = model_name or CATCHUP_GEMINI_MODEL
        self._fallback_model = CATCHUP_GEMINI_FALLBACK_MODEL
        self._client = None

    @property
    def enabled(self) -> bool:
        return bool(self.api_key)

    def _ensure_client(self):
        if self._client is not None:
            return self._client
        import google.generativeai as genai

        genai.configure(api_key=self.api_key)
        self._client = genai.GenerativeModel(self.model_name)
        return self._client

    def _request(self, client, prompt: str) -> str:
        response = client.generate_content(
            prompt,
            generation_config={
                "response_mime_type": "application/json",
                "temperature": 0.35,
                "max_output_tokens": 2048,
            },
            request_options={"timeout": CATCHUP_GEMINI_TIMEOUT_SECONDS},
        )
        return response.text or ""

    def _generate(self, context: MatchContext) -> str:
        client = self._ensure_client()
        payload = json.dumps(prompt_payload(context), indent=2)
        prompt = (
            f"{SYSTEM_PROMPT}\n\n"
            f"MATCH CONTEXT (JSON):\n{payload}\n\n"
            "Return the JSON object only."
        )
        try:
            return self._request(client, prompt)
        except Exception as exc:
            message = str(exc)
            model_gone = "404" in message or "no longer available" in message.lower()
            if not model_gone or self.model_name == self._fallback_model:
                raise
            print(
                f"[catchup] model '{self.model_name}' unavailable, retrying with "
                f"'{self._fallback_model}'"
            )
            self.model_name = self._fallback_model
            self._client = None
            return self._request(self._ensure_client(), prompt)

    @staticmethod
    def _parse(raw: str) -> CatchUpNarrative:
        text = FENCE_RE.sub("", (raw or "").strip())
        return CatchUpNarrative(**json.loads(text))

    async def synthesize(
        self, context: MatchContext
    ) -> Tuple[CatchUpNarrative, NarrativeValidation]:
        if self.enabled:
            try:
                raw = await asyncio.to_thread(self._generate, context)
                narrative = self._parse(raw)
                validation = validate_narrative(narrative, context)
                if not validation.passed:
                    # A bad event explanation must not discard an otherwise
                    # grounded AI recap. Replace only explanations explicitly
                    # rejected by the event checks, then validate everything
                    # again. Unknown IDs and invalid summary facts still fail.
                    by_id = {event.event_id: event for event in context.events}
                    repaired = []
                    for moment in narrative.key_moments:
                        event = by_id.get(moment.event_id)
                        rejected = any(
                            issue.startswith((
                                f"number outside event {moment.event_id}: ",
                                f"wrong player attribution for {moment.event_id}: ",
                            )) or issue == f"empty explanation for {moment.event_id}"
                            for issue in validation.issues
                        )
                        if event is not None and rejected:
                            repaired.append(KeyMoment(event_id=event.event_id,
                                why_it_mattered=event.narrative_hint))
                        else:
                            repaired.append(moment)
                    narrative = narrative.model_copy(update={"key_moments": repaired})
                    validation = validate_narrative(narrative, context)
                validation.source = "gemini"
                if validation.passed:
                    return narrative, validation
                print(f"[catchup] Gemini narrative rejected: {validation.issues}")
                fallback = fallback_narrative(context)
                fallback_validation = validate_narrative(fallback, context)
                fallback_validation.source = "fallback"
                fallback_validation.issues = [
                    f"gemini: {issue}" for issue in validation.issues
                ][:MAX_ISSUES]
                return fallback, fallback_validation
            except Exception as exc:  # network, quota, malformed JSON, schema
                print(f"[catchup] Gemini generation failed, using fallback: {exc}")

        fallback = fallback_narrative(context)
        return fallback, validate_narrative(fallback, context)
