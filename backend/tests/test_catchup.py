"""Phase 0 tests for Adaptive AI Match Catch-Up.

Validated against the single demo match (2023 IPL final, id 1370353): the
deterministic engine, the context windows, the checkpoint store, the narrative
guardrails and the API surface.
"""

import asyncio

import pytest
from fastapi.testclient import TestClient

import backend.app.main as main
from backend.app.catchup.ai import (
    CatchUpAIService,
    fallback_narrative,
    validate_narrative,
)
from backend.app.catchup.checkpoints import CheckpointStore
from backend.app.catchup.context import build_context
from backend.app.catchup.events import extract_events, pressure_index, state_at
from backend.app.catchup.models import CatchUpNarrative, KeyMoment
from backend.app.catchup.service import CatchUpService
from backend.app.engine.replay_feed import ReplayMatchFeed

MATCH_ID = "1370353"


@pytest.fixture()
def feed():
    return ReplayMatchFeed(match_id=MATCH_ID)


@pytest.fixture()
def store(tmp_path):
    return CheckpointStore(db_path=str(tmp_path / "checkpoints.sqlite"))


@pytest.fixture()
def service(store):
    # api_key="" forces the deterministic writer: the tests never call Gemini.
    return CatchUpService(checkpoints=store, ai=CatchUpAIService(api_key=""))


# --------------------------------------------------------------- engine


def test_pressure_index_stays_in_range(feed):
    seen = []
    while feed.step_next() is not None:
        seen.append(pressure_index(feed.get_current_state()))
    assert seen
    assert all(value is not None and 0 <= value <= 100 for value in seen)


def test_event_extraction_covers_innings_break_wickets_and_finish(feed):
    feed.jump_to_delivery(len(feed.deliveries))
    events = extract_events(feed.match_info, feed.deliveries, 0, feed.current_index)

    kinds = {event.kind for event in events}
    assert {"innings_break", "wicket", "match_end"} <= kinds

    impacts = [event.impact for event in events]
    assert impacts == sorted(impacts, reverse=True)

    ids = [event.event_id for event in events]
    assert len(ids) == len(set(ids))

    for event in events:
        assert 0 <= event.delivery_index < feed.current_index
        assert event.score_before.label and event.score_after.label
        assert event.narrative_hint


def test_events_respect_the_selected_window(feed):
    feed.jump_to_over(14, 2)
    start = feed.current_index
    events = extract_events(
        feed.match_info, feed.deliveries, start, len(feed.deliveries)
    )
    assert events
    assert all(event.delivery_index >= start for event in events)


def test_context_window_for_late_joiner(feed):
    feed.jump_to_over(14, 2)
    context = build_context(
        feed.match_info,
        feed.deliveries,
        from_index=0,
        to_index=feed.current_index,
        mode="get_me_up_to_speed",
        current_state=feed.get_current_state(),
    )
    assert context.window.from_index == 0
    assert context.window.to_index == feed.current_index
    assert context.window.from_label == "Start of the match"
    assert context.window.deliveries_covered == feed.current_index
    assert context.innings_summaries
    assert context.phase_summaries
    assert context.state_now.runs == 158
    assert context.state_now.target == 171


def test_context_window_without_a_checkpoint_labels_the_start(feed):
    """A mid-match window with no saved checkpoint must still build.

    ``since_last_checked`` normally supplies a checkpoint, but an explicit
    ``from_index`` can arrive without one (a benchmark or a fixed window), and
    the window label used to dereference None.
    """
    feed.jump_to_delivery(210)
    context = build_context(
        feed.match_info,
        feed.deliveries,
        from_index=186,
        to_index=feed.current_index,
        mode="since_last_checked",
        current_state=feed.get_current_state(),
    )
    assert context.window.from_label == context.state_before.label
    assert context.window.from_index == 186
    assert context.window.to_index == 210


# ---------------------------------------------------------- narrative


def test_fallback_narrative_is_fully_grounded(feed):
    feed.jump_to_over(14, 2)
    context = build_context(
        feed.match_info,
        feed.deliveries,
        from_index=0,
        to_index=feed.current_index,
        current_state=feed.get_current_state(),
    )
    narrative = fallback_narrative(context)
    validation = validate_narrative(narrative, context)

    assert validation.passed, validation.issues
    assert narrative.headline
    assert narrative.progression
    assert narrative.key_moments
    for moment in narrative.key_moments:
        assert any(event.event_id == moment.event_id for event in context.events)


def test_validation_rejects_invented_numbers_and_event_ids(feed):
    feed.jump_to_over(14, 2)
    context = build_context(
        feed.match_info,
        feed.deliveries,
        from_index=0,
        to_index=feed.current_index,
        current_state=feed.get_current_state(),
    )
    invented = CatchUpNarrative(
        headline="A fabricated 482-run chase",
        summary=(
            "Nobody scored 999 runs here, but the invented figure of 482 is "
            "described in enough words to satisfy the length check."
        ),
        progression=["A completely invented passage of play"],
        key_moments=[
            KeyMoment(event_id="wicket-99999", why_it_mattered="Because 777 balls were bowled.")
        ],
        tactical_note="",
    )
    validation = validate_narrative(invented, context)

    assert validation.passed is False
    assert any("unknown event_id" in issue for issue in validation.issues)
    assert any("unverified number" in issue for issue in validation.issues)


# --------------------------------------------------------- checkpoints


def test_checkpoint_store_roundtrip(store):
    saved = store.save(
        match_id=MATCH_ID,
        delivery_index=84,
        innings=2,
        over_num=13,
        ball_num=6,
        runs=141,
        wickets=4,
        overs_completed=14.0,
        label="left for dinner",
    )
    assert saved.position == "141/4 (14.0 ov)"

    latest = store.latest(MATCH_ID)
    assert latest is not None and latest.checkpoint_id == saved.checkpoint_id
    assert len(store.list(MATCH_ID)) == 1
    assert store.get(saved.checkpoint_id).delivery_index == 84
    assert store.delete(saved.checkpoint_id) is True
    assert store.latest(MATCH_ID) is None


def test_build_card_for_both_capabilities(feed, service, store):
    feed.jump_to_over(10, 2)
    snapshot = state_at(feed.match_info, feed.deliveries, feed.current_index)
    saved = store.save(
        match_id=MATCH_ID,
        delivery_index=feed.current_index,
        innings=snapshot.current_innings,
        over_num=feed.deliveries[feed.current_index - 1].over,
        ball_num=feed.deliveries[feed.current_index - 1].ball,
        runs=snapshot.runs,
        wickets=snapshot.wickets,
        overs_completed=snapshot.overs_completed,
        label="first look",
    )

    feed.jump_to_over(14, 2)
    since = asyncio.run(service.build_card(feed, mode="since_last_checked"))
    assert since.checkpoint is not None
    assert since.checkpoint.checkpoint_id == saved.checkpoint_id
    assert since.window.from_index == saved.delivery_index
    assert since.window.to_index == feed.current_index
    assert since.window.deliveries_covered == feed.current_index - saved.delivery_index
    assert since.validation.passed
    assert since.validation.source == "fallback"
    assert since.turning_points

    full = asyncio.run(service.build_card(feed, mode="get_me_up_to_speed"))
    assert full.window.from_index == 0
    assert full.narrative.summary
    assert full.narrative.key_moments


def _save_checkpoint_at(feed, store, over: int) -> object:
    feed.jump_to_over(over, 2)
    index = feed.current_index
    state = state_at(feed.match_info, feed.deliveries, index)
    return store.save(
        match_id=MATCH_ID,
        delivery_index=index,
        innings=state.current_innings,
        over_num=feed.deliveries[index - 1].over,
        ball_num=feed.deliveries[index - 1].ball,
        runs=state.runs,
        wickets=state.wickets,
        overs_completed=state.overs_completed,
        label=f"over {over}",
    )


def test_checkpoint_recap_starts_at_checkpoint_and_skips_earlier_overs(
    feed, service, store
):
    saved = _save_checkpoint_at(feed, store, 4)
    start_index = saved.delivery_index

    feed.jump_to_over(10, 2)
    end_index = feed.current_index
    card = asyncio.run(
        service.build_card(
            feed, mode="since_last_checked", checkpoint_id=saved.checkpoint_id
        )
    )

    # The recap covers checkpoint -> current position and nothing before it.
    assert card.window.from_index == start_index
    assert card.window.to_index == end_index
    boundary = state_at(feed.match_info, feed.deliveries, start_index)
    assert card.window.from_label == f"{boundary.batting_team} {saved.position}"
    assert card.checkpoint is not None
    assert card.checkpoint.checkpoint_id == saved.checkpoint_id
    assert card.turning_points
    assert all(point.event.delivery_index >= start_index for point in card.turning_points)

    events = service._events(feed, card.window.from_index, card.window.to_index)
    assert all(event.delivery_index >= start_index for event in events)
    assert not any(
        point.event.kind == "innings_break" for point in card.turning_points
    )


def test_checkpoint_recap_says_when_there_is_nothing_new(feed, service, store):
    saved = _save_checkpoint_at(feed, store, 8)
    card = asyncio.run(
        service.build_card(
            feed, mode="since_last_checked", checkpoint_id=saved.checkpoint_id
        )
    )

    assert card.window.is_empty
    assert card.window.deliveries_covered == 0
    assert card.note


class CountingAI:
    """Deterministic writer that records how many model calls were made."""

    def __init__(self):
        self.calls = 0

    async def synthesize(self, context):
        self.calls += 1
        narrative = fallback_narrative(context)
        return narrative, validate_narrative(narrative, context)


def test_card_generation_is_manual_and_cached(feed, store):
    counting = CountingAI()
    service = CatchUpService(checkpoints=store, ai=counting)
    feed.jump_to_over(10, 2)

    first = asyncio.run(service.build_card(feed))
    assert counting.calls == 1

    # Pressing nothing must not spend a second model call: the same reference
    # window returns the stored card.
    again = asyncio.run(service.build_card(feed))
    assert counting.calls == 1
    assert again.generated_at == first.generated_at

    # The manual Refresh button is the only thing that regenerates.
    refreshed = asyncio.run(service.build_card(feed, refresh=True))
    assert counting.calls == 2
    assert refreshed.window.to_index == first.window.to_index


def test_reference_window_bounds_the_card_and_turning_points(feed, service):
    feed.jump_to_over(14, 2)
    end = feed.current_index
    assert end > 186

    card = asyncio.run(service.build_card(feed, from_index=186, to_index=end))
    assert card.window.from_index == 186
    assert card.window.to_index == end
    assert card.window.deliveries_covered == end - 186
    assert card.turning_points
    assert all(point.event.delivery_index >= 186 for point in card.turning_points)

    first = service.turning_points(feed, limit=3, from_index=186, to_index=end)
    second = service.turning_points(feed, limit=3, from_index=186, to_index=end)
    assert first
    assert [point.event.event_id for point in first] == [
        point.event.event_id for point in second
    ]
    assert all(point.event.delivery_index >= 186 for point in first)


def test_since_last_checked_without_checkpoint_falls_back_to_full_match(feed, service):
    feed.jump_to_over(12, 2)
    card = asyncio.run(service.build_card(feed, mode="since_last_checked"))
    assert card.checkpoint is None
    assert card.window.from_index == 0
    assert card.note


def test_turning_point_detail_exposes_navigation(feed, service):
    feed.jump_to_over(14, 2)
    points = service.turning_points(feed, limit=3)
    assert points
    detail = service.turning_point(feed, points[0].event.event_id)
    assert detail is not None
    assert detail.navigation["delivery_index"] == points[0].event.delivery_index
    assert detail.equation_before and detail.equation_after
    assert "pressure_before" in detail.stats


# ----------------------------------------------------------------- api


@pytest.fixture()
def api(tmp_path):
    main.feed = ReplayMatchFeed(match_id=MATCH_ID)
    main.catchup_service = CatchUpService(
        checkpoints=CheckpointStore(db_path=str(tmp_path / "api_checkpoints.sqlite")),
        ai=CatchUpAIService(api_key=""),
    )
    with TestClient(main.app) as client:
        yield client
    main.feed = None
    main.catchup_service = None


def test_api_catch_up_checkpoints_and_since_last_checked(api):
    seeked = api.post("/api/simulation/seek", params={"delivery_index": 90})
    assert seeked.status_code == 200
    assert seeked.json()["delivery_index"] == 90

    up_to_speed = api.get(
        "/api/matches/current/catch-up", params={"mode": "get_me_up_to_speed"}
    )
    assert up_to_speed.status_code == 200
    card = up_to_speed.json()
    assert card["window"]["from_index"] == 0
    assert card["narrative"]["headline"]
    assert card["validation"]["source"] == "fallback"

    saved = api.post("/api/checkpoints", json={"label": "demo checkpoint"})
    assert saved.status_code == 201
    checkpoint = saved.json()
    assert checkpoint["delivery_index"] == 90

    listed = api.get("/api/checkpoints")
    assert listed.status_code == 200
    assert any(item["checkpoint_id"] == checkpoint["checkpoint_id"] for item in listed.json())

    api.post("/api/simulation/seek", params={"delivery_index": 110})
    since = api.get(
        "/api/matches/current/catch-up", params={"mode": "since_last_checked"}
    ).json()
    assert since["checkpoint"]["checkpoint_id"] == checkpoint["checkpoint_id"]
    assert since["window"]["from_index"] == 90
    assert since["window"]["to_index"] == 110

    wrong_match = api.post("/api/checkpoints", json={"match_id": "0000000"})
    assert wrong_match.status_code == 400

    deleted = api.delete(f"/api/checkpoints/{checkpoint['checkpoint_id']}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert api.get("/api/checkpoints").json() == []


def test_api_turning_points_and_delivery_navigation(api):
    api.post("/api/simulation/seek", params={"delivery_index": 120})

    points = api.get("/api/matches/current/turning-points", params={"limit": 3}).json()
    assert 0 < len(points) <= 3

    event_id = points[0]["event"]["event_id"]
    detail = api.get(f"/api/matches/current/turning-points/{event_id}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["navigation"]["delivery_index"] == points[0]["event"]["delivery_index"]
    assert body["equation_before"]

    target = body["navigation"]["delivery_index"]
    seeked = api.post("/api/simulation/seek", params={"delivery_index": target})
    assert seeked.status_code == 200
    assert seeked.json()["delivery_index"] == target

    missing = api.get("/api/matches/current/turning-points/wicket-99999")
    assert missing.status_code == 404


def test_api_reference_window_and_manual_refresh(api):
    api.post("/api/simulation/seek", params={"delivery_index": 210})

    card = api.get(
        "/api/matches/current/catch-up",
        params={"mode": "get_me_up_to_speed", "from_index": 186, "to_index": 210},
    ).json()
    assert card["window"]["from_index"] == 186
    assert card["window"]["to_index"] == 210
    assert card["window"]["deliveries_covered"] == 24
    assert card["turning_points"]
    assert all(point["event"]["delivery_index"] >= 186 for point in card["turning_points"])

    points = api.get(
        "/api/matches/current/turning-points",
        params={"limit": 3, "from_index": 186, "to_index": 210},
    ).json()
    assert points
    assert all(point["event"]["delivery_index"] >= 186 for point in points)

    cached = api.get(
        "/api/matches/current/catch-up",
        params={"mode": "get_me_up_to_speed", "from_index": 186, "to_index": 210},
    ).json()
    assert cached["generated_at"] == card["generated_at"]

    refreshed = api.get(
        "/api/matches/current/catch-up",
        params={
            "mode": "get_me_up_to_speed",
            "from_index": 186,
            "to_index": 210,
            "refresh": "true",
        },
    ).json()
    assert refreshed["window"]["to_index"] == 210
    assert refreshed["narrative"]["headline"]
