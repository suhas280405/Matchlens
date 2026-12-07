"""Adaptive AI Match Catch-Up.

One feature, three capabilities:

* ``get_me_up_to_speed``   - summarise the match so far for a late joiner.
* ``since_last_checked``   - summarise only the window after a saved checkpoint.
* ``turning_point``        - explain a ranked moment with before/after stats and
                             a delivery-level navigation target.

Python owns every fact (windows, events, rankings, statistics). Gemini only
selects and explains among the candidates it is given; its output is validated
against those facts before it reaches the UI.
"""

from .models import (
    CatchUpCard,
    CatchUpNarrative,
    CatchUpMode,
    CheckpointCreate,
    MatchContext,
    MatchEvent,
    ScoreSnapshot,
    TurningPoint,
    ViewingCheckpoint,
)

__all__ = [
    "CatchUpCard",
    "CatchUpNarrative",
    "CatchUpMode",
    "CheckpointCreate",
    "MatchContext",
    "MatchEvent",
    "ScoreSnapshot",
    "TurningPoint",
    "ViewingCheckpoint",
]
