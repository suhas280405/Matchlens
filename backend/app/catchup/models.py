from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

# The two narrative capabilities share one pipeline; the turning point explorer
# consumes the same ranked events.
CatchUpMode = Literal["get_me_up_to_speed", "since_last_checked"]


class ScoreSnapshot(BaseModel):
    """Deterministic state at a point in the replay."""

    innings: int = 1
    batting_team: str = ""
    bowling_team: str = ""
    runs: int = 0
    wickets: int = 0
    overs: float = 0.0
    legal_balls: int = 0
    balls_remaining: int = 0
    crr: float = 0.0
    target: Optional[int] = None
    runs_needed: Optional[int] = None
    rrr: Optional[float] = None
    # Uncalibrated 0-100 pressure heuristic, never a win probability.
    pressure_index: Optional[int] = None
    label: str = ""


class MatchEvent(BaseModel):
    """A candidate moment extracted and scored by the deterministic engine."""

    event_id: str
    kind: str
    label: str
    innings: int = 1
    over: int = 0
    ball: int = 1
    delivery_index: int = 0
    score_before: ScoreSnapshot
    score_after: ScoreSnapshot
    batter: str = ""
    bowler: str = ""
    runs: int = 0
    is_wicket: bool = False
    players: List[str] = Field(default_factory=list)
    impact: float = 0.0
    impact_label: str = "Low"
    narrative_hint: str = ""
    position_label: str = ""


class TurningPoint(BaseModel):
    """A ranked event ready for the Turning Point Explorer."""

    event: MatchEvent
    why_it_mattered: str = ""
    pressure_delta: int = 0
    navigation: Dict[str, int] = Field(default_factory=dict)


class KeyMoment(BaseModel):
    event_id: str
    why_it_mattered: str


class CatchUpNarrative(BaseModel):
    """The only shape the AI (or the fallback) may return."""

    headline: str
    summary: str
    progression: List[str] = Field(default_factory=list)
    key_moments: List[KeyMoment] = Field(default_factory=list)
    tactical_note: str = ""


class NarrativeValidation(BaseModel):
    passed: bool = False
    source: Literal["gemini", "fallback"] = "fallback"
    issues: List[str] = Field(default_factory=list)


class PhaseSummary(BaseModel):
    name: str
    innings: int
    runs: int = 0
    wickets: int = 0
    overs: float = 0.0
    run_rate: float = 0.0
    boundaries: int = 0


class InningsSummary(BaseModel):
    innings: int
    batting_team: str = ""
    bowling_team: str = ""
    runs: int = 0
    wickets: int = 0
    overs: float = 0.0
    run_rate: float = 0.0
    target: Optional[int] = None
    finished: bool = False
    top_batters: List[str] = Field(default_factory=list)
    top_bowlers: List[str] = Field(default_factory=list)


class WindowInfo(BaseModel):
    """The slice of the replay this card covers."""

    mode: CatchUpMode = "get_me_up_to_speed"
    from_index: int = 0
    to_index: int = 0
    from_label: str = "Start of the match"
    to_label: str = ""
    deliveries_covered: int = 0
    overs_covered: float = 0.0
    is_empty: bool = False


class MatchContext(BaseModel):
    """Everything the model is allowed to talk about."""

    match_id: str
    team1: str = ""
    team2: str = ""
    venue: str = ""
    match_date: str = ""
    season: str = ""
    status: str = "LIVE"
    winner: Optional[str] = None
    overs_limit: float = 20.0
    mode: CatchUpMode = "get_me_up_to_speed"
    window: WindowInfo
    state_before: ScoreSnapshot
    state_now: ScoreSnapshot
    events: List[MatchEvent] = Field(default_factory=list)
    phase_summaries: List[PhaseSummary] = Field(default_factory=list)
    innings_summaries: List[InningsSummary] = Field(default_factory=list)
    milestones: List[str] = Field(default_factory=list)
    recent_overs: List[str] = Field(default_factory=list)
    match_notes: List[str] = Field(default_factory=list)


class ViewingCheckpoint(BaseModel):
    """A manually saved viewing position."""

    checkpoint_id: str
    viewer_key: str = "demo"
    match_id: str
    label: str = ""
    delivery_index: int = 0
    innings: int = 1
    over_num: int = 0
    ball_num: int = 1
    runs: int = 0
    wickets: int = 0
    overs_completed: float = 0.0
    created_at: str = ""
    position: str = ""


class CheckpointCreate(BaseModel):
    match_id: Optional[str] = None
    label: str = ""
    # Defaults to the live replay position; an explicit index is resolved
    # through the deterministic engine so the saved snapshot always matches it.
    delivery_index: Optional[int] = None


class CatchUpCard(BaseModel):
    """Payload for the interactive catch-up card."""

    match_id: str
    mode: CatchUpMode
    generated_at: str
    window: WindowInfo
    state_before: ScoreSnapshot
    state_now: ScoreSnapshot
    narrative: CatchUpNarrative
    validation: NarrativeValidation
    turning_points: List[TurningPoint] = Field(default_factory=list)
    checkpoint: Optional[ViewingCheckpoint] = None
    note: str = ""
    latency_ms: int = 0


class EventDetail(BaseModel):
    """Single-moment payload behind ``/turning-points/{event_id}``."""

    event: MatchEvent
    why_it_mattered: str = ""
    pressure_delta: int = 0
    navigation: Dict[str, int] = Field(default_factory=dict)
    equation_before: str = ""
    equation_after: str = ""
    stats: Dict[str, Any] = Field(default_factory=dict)
