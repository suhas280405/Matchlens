import duckdb
import pytest
from backend.app.engine.models import DeliveryEvent
from backend.app.engine.state_tracker import MatchStateTracker
from backend.app.engine.similarity import MatchTwinEngine
from backend.app.data.db import DuckDBService
from backend.app.engine.replay_feed import ReplayMatchFeed


def test_state_tracker_basic():
    info = {
        "match_id": "test_1",
        "teams": ["Chennai Super Kings", "Gujarat Titans"],
        "venue": "Narendra Modi Stadium",
        "toss_winner": "Chennai Super Kings",
        "toss_decision": "field"
    }
    tracker = MatchStateTracker(info)
    assert tracker.batting_team == "Gujarat Titans"
    assert tracker.bowling_team == "Chennai Super Kings"
    assert tracker.runs == 0
    assert tracker.wickets == 0

    # Deliver 6 balls in over 0
    for b in range(1, 7):
        deliv = DeliveryEvent(
            match_id="test_1",
            innings=1,
            over=0,
            ball=b,
            legal_ball_num=b,
            batter="Shubman Gill",
            bowler="Deepak Chahar",
            non_striker="Wriddhiman Saha",
            runs_batter=1 if b % 2 != 0 else 4,
            runs_extras=0,
            runs_total=1 if b % 2 != 0 else 4,
            is_wicket=False,
        )
        tracker.process_delivery(deliv)

    state = tracker.get_match_state()
    assert state.runs == 15  # 1 + 4 + 1 + 4 + 1 + 4 = 15
    assert state.wickets == 0
    assert state.overs_completed == 1.0
    assert state.crr == 15.0
    assert len(state.momentum_events) == 1
    assert state.momentum_events[0].swing_type == "batting_surge"


def test_similarity_match_twin():
    engine = MatchTwinEngine()
    result = engine.find_similar_situations(
        balls_remaining=30,
        wickets_lost=4,
        runs_needed=50,
        rrr=10.0,
        limit=3
    )
    assert result.total_historical_matches > 0
    assert len(result.similar_matches) <= 3
    assert result.has_enough_samples is True
    assert 0.0 <= result.win_percentage <= 100.0
    top = result.similar_matches[0]
    assert top.target_runs > 0
    assert top.balls_remaining > 0


def test_duckdb_head_to_head():
    db = DuckDBService()
    # Check famous matchup: V Kohli vs JJ Bumrah
    h2h = db.get_head_to_head("V Kohli", "JJ Bumrah")
    assert h2h is not None
    assert h2h.balls_faced > 0
    assert h2h.runs_scored > 0


def test_replay_feed_stepping():
    feed = ReplayMatchFeed()
    assert len(feed.deliveries) > 0
    initial_idx = feed.current_index
    deliv = feed.step_next()
    assert deliv is not None
    assert feed.current_index == initial_idx + 1
    state = feed.get_current_state()
    assert state.runs >= 0


# --------------------------------------------------------------------------
# Phase 1 regressions: revised targets, match completion, Match Twin filtering
# --------------------------------------------------------------------------

def _ball(match_id, innings, over, ball, batter, bowler, runs, legal_ball_num=None):
    return DeliveryEvent(
        match_id=match_id,
        innings=innings,
        over=over,
        ball=ball,
        legal_ball_num=legal_ball_num or ball,
        batter=batter,
        bowler=bowler,
        non_striker="Non Striker",
        runs_batter=runs,
        runs_extras=0,
        runs_total=runs,
        is_wicket=False,
    )


def test_dl_revised_target_and_completion():
    """2023 IPL final: the chase is 171 in 15 overs (D/L), not 215 in 20."""
    feed = ReplayMatchFeed(match_id="1370353")
    feed.jump_to_over(14, 2)
    state = feed.get_current_state()

    assert state.target == 171
    assert state.overs_limit == 15.0
    assert state.overs_completed == 14.0
    assert state.runs == 158
    assert state.runs_needed == 13
    assert state.balls_remaining == 6
    assert state.rrr == 13.0

    while feed.step_next() is not None:
        pass
    final = feed.get_current_state()

    assert final.runs == 171
    assert final.wickets == 5
    assert final.balls_remaining == 0
    assert final.runs_needed == 0
    assert final.status == "COMPLETED"
    assert final.winner == "Chennai Super Kings"


def test_normal_chase_target_and_overs_limit_unchanged():
    """A full 20-over chase keeps target = innings 1 + 1 and 120 balls."""
    info = {
        "match_id": "synthetic_full",
        "teams": ["Team A", "Team B"],
        "overs_limit": 20,
        "innings_meta": [
            {"target_runs": None, "overs": None},
            {"target_runs": 161, "overs": 20},
        ],
    }
    tracker = MatchStateTracker(info)
    tracker.process_delivery(_ball("synthetic_full", 1, 0, 1, "Batter A", "Bowler A", 4))
    tracker.process_delivery(_ball("synthetic_full", 2, 0, 1, "Batter B", "Bowler B", 1))
    state = tracker.get_match_state()

    assert state.target == 161
    assert state.overs_limit == 20.0
    assert state.balls_remaining == 119
    assert state.runs_needed == 160
    assert state.status == "LIVE"


def test_target_falls_back_to_innings_plus_one_without_metadata():
    """Files without an explicit target block still derive innings 1 + 1."""
    info = {"match_id": "synthetic_legacy", "teams": ["Team A", "Team B"]}
    tracker = MatchStateTracker(info)
    tracker.process_delivery(_ball("synthetic_legacy", 1, 0, 1, "Batter A", "Bowler A", 4))
    tracker.process_delivery(_ball("synthetic_legacy", 2, 0, 1, "Batter B", "Bowler B", 1))
    state = tracker.get_match_state()

    assert state.target == 5
    assert state.overs_limit == 20.0
    assert state.balls_remaining == 119


def test_match_twin_excludes_current_match():
    engine = MatchTwinEngine()
    kwargs = dict(balls_remaining=30, wickets_lost=5, runs_needed=44, rrr=8.8, limit=10)

    # The demo match has a checkpoint in this window, so it can be the top hit.
    unfiltered = engine.find_similar_situations(**kwargs)
    assert any(item.match_id == "1370353" for item in unfiltered.similar_matches)

    filtered = engine.find_similar_situations(exclude_match_id="1370353", **kwargs)
    assert filtered.similar_matches
    assert all(item.match_id != "1370353" for item in filtered.similar_matches)
    assert len({item.match_id for item in filtered.similar_matches}) == len(filtered.similar_matches)


def test_match_twin_counts_one_checkpoint_per_match():
    engine = MatchTwinEngine()
    balls_remaining, wickets_lost, runs_needed = 30, 5, 44
    result = engine.find_similar_situations(
        balls_remaining=balls_remaining,
        wickets_lost=wickets_lost,
        runs_needed=runs_needed,
        rrr=8.8,
        limit=3,
        exclude_match_id="1370353",
    )

    rn_tolerance = max(6, int(round(abs(runs_needed) * 0.25)))
    con = duckdb.connect(engine.db_path, read_only=True)
    try:
        rows, distinct_matches = con.execute(
            """
            SELECT COUNT(*), COUNT(DISTINCT match_id) FROM chase_checkpoints
            WHERE balls_remaining BETWEEN ? AND ?
              AND current_wickets BETWEEN ? AND ?
              AND runs_needed BETWEEN ? AND ?
              AND match_id <> ?
            """,
            [
                max(0, balls_remaining - 12), min(120, balls_remaining + 12),
                max(0, wickets_lost - 2), min(10, wickets_lost + 2),
                max(0, runs_needed - rn_tolerance), runs_needed + rn_tolerance,
                "1370353",
            ],
        ).fetchone()
    finally:
        con.close()

    assert rows > distinct_matches  # the raw table really does duplicate matches
    assert result.total_historical_matches == distinct_matches


def test_match_twin_filters_by_runs_needed():
    engine = MatchTwinEngine()
    runs_needed = 50
    result = engine.find_similar_situations(
        balls_remaining=30, wickets_lost=4, runs_needed=runs_needed, rrr=10.0, limit=10
    )
    band = result.filters["runs_needed"]
    assert band[0] <= runs_needed <= band[1]
    for item in result.similar_matches:
        assert band[0] <= item.runs_needed <= band[1]


def test_match_twin_respects_date_cutoff():
    engine = MatchTwinEngine()
    result = engine.find_similar_situations(
        balls_remaining=30,
        wickets_lost=4,
        runs_needed=50,
        rrr=10.0,
        limit=5,
        before_date="2018-01-01",
    )
    for item in result.similar_matches:
        assert item.match_date < "2018-01-01"


def test_match_twin_reports_insufficient_samples():
    engine = MatchTwinEngine()
    result = engine.find_similar_situations(
        balls_remaining=4, wickets_lost=9, runs_needed=400, rrr=60.0, limit=3
    )
    assert result.total_historical_matches == 0
    assert result.has_enough_samples is False
    assert result.win_percentage is None
    assert result.note
