"""The demo cache must stay factual and respect the viewer's replay position."""
import pytest
from fastapi.testclient import TestClient

from backend.app.data.demo_cache import analyst_context, load_demo_cache
from backend.app.engine.replay_feed import ReplayMatchFeed
import backend.app.main as main


def test_featured_context_has_complete_historical_examples():
    cache = load_demo_cache("1529297")
    rohit, bhuvi = "740742ef", "2e81a32d"
    opponent = cache["player_history"][rohit]["opponent_batting"]["current_team"]
    assert (opponent["matches"], opponent["runs"], opponent["balls_faced"]) == (26, 648, 454)
    matchup = cache["matchups"][f"{rohit}:{bhuvi}"]
    assert (matchup["runs"], matchup["balls_faced"], matchup["bowler_wickets"]) == (96, 72, 1)
    assert "1529297" not in matchup["match_ids"]
    assert len(cache["players"]) == 24
    for history in cache["player_history"].values():
        assert all(row["date"] < "2026-05-10" for key in ("recent_batting", "recent_bowling") for row in history[key])


def test_no_future_substitutes_results_or_interviews():
    start = analyst_context("1529297", 0)
    assert len(start["players"]) == 22
    assert "D Padikkal" not in {p["name"] for p in start["players"].values()}
    assert "Raghu Sharma" not in {p["name"] for p in start["players"].values()}
    assert start["events"] == start["substitutions"] == start["post_match_context"] == []
    for position in (18, 123, 238, 249):
        context = analyst_context("1529297", position)
        assert len(context["events"]) == position
        assert all(s["effective_delivery_index"] <= position for s in context["substitutions"])
        assert context["post_match_context"] == []
        assert "winner" not in context["match"]
        twins = context["snapshot"]["match_twins"]
        if twins:
            assert all(t["date"] < "2026-05-10" and t["match_id"] != "1529297" for t in twins["examples"])
    assert analyst_context("1529297", 254)["post_match_context"]


def test_entry_resources_and_scenarios_are_grounded():
    context = analyst_context("1529297", 238)
    s = context["snapshot"]
    assert (s["runs"], s["wickets"], s["runs_needed"], s["balls_remaining"]) == (149, 7, 18, 12)
    assert "KH Pandya" not in s["current_batters"]
    assert s["partnership"] == {"runs": 0, "legal_balls": 0}
    remaining = {x["name"]: x["quota_balls_remaining"] for x in s["bowling_resources"]}
    assert remaining["JJ Bumrah"] == 6
    assert remaining["RA Bawa"] == 12
    assert remaining["C Bosch"] == remaining["DL Chahar"] == 0
    assert [x["runs_needed_after"] for x in context["what_if"]] == [12, 10, 6]
    assert all(x["synthetic"] for x in context["what_if"])
    assert not any(x["synthetic"] for x in context["conditions"].values())
    assert context["conditions"]["dew"]["observed"] is None


def test_endpoint_uses_selected_match_and_position(monkeypatch):
    feed = ReplayMatchFeed("1529297")
    feed.jump_to_delivery(238)
    monkeypatch.setattr(main, "feed", feed)
    client = TestClient(main.app)
    response = client.get("/api/matches/current/analyst-cache")
    assert response.status_code == 200
    assert response.json()["snapshot"]["delivery_index"] == 238
    monkeypatch.setattr(main, "feed", ReplayMatchFeed("1370353"))
    assert client.get("/api/matches/current/analyst-cache").status_code == 404
    with pytest.raises(FileNotFoundError):
        load_demo_cache("../../config")
