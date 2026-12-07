"""Flagship parity and replay regression checks; no paid model calls."""
import asyncio

import pytest
from fastapi.testclient import TestClient

import backend.app.main as main
from backend.app.config import DEFAULT_MATCH_ID
from backend.app.library import build_library
from backend.app.engine.replay_feed import ReplayMatchFeed
from backend.app.ai.gemini_service import GeminiService
from backend.app.catchup.ai import CatchUpAIService
from backend.app.catchup.checkpoints import CheckpointStore
from backend.app.catchup.service import CatchUpService


@pytest.mark.parametrize('match_id,total,wickets,target,overs', [
    ('1529297', 167, 8, 167, 20.0),
    ('1370353', 171, 5, 171, 15.0),
    ('1181768', 148, 7, 150, 20.0),
])
def test_replays_reach_recorded_finish(match_id, total, wickets, target, overs):
    f = ReplayMatchFeed(match_id)
    while f.step_next() is not None:
        pass
    s = f.get_current_state()
    assert (s.runs, s.wickets, s.target, s.overs_completed) == (total, wickets, target, overs)
    assert s.status == 'COMPLETED'
    assert s.winner == f.match_info['outcome']['winner']
    end = s.model_dump()
    f.jump_to_delivery(len(f.deliveries))
    assert f.get_current_state().model_dump() == end


def test_flagship_reference_positions():
    f = ReplayMatchFeed('1529297')
    for innings, over, index, runs, wickets in [
        (1, 6, 37, 53, 3), (1, 20, 123, 166, 7),
        (2, 18, 238, 149, 7), (2, 19, 244, 152, 7),
        (2, 20, 254, 167, 8),
    ]:
        f.jump_to_over(over, innings)
        s = f.get_current_state()
        assert (f.current_index, s.runs, s.wickets) == (index, runs, wickets)
    # Ten recorded deliveries in the final over include three wide deliveries and one no-ball.
    final_over = [d for d in f.deliveries if d.innings == 2 and d.over == 19]
    assert len(final_over) == 10
    assert sum(d.extra_type not in ('wides', 'noballs') for d in final_over) == 6


def test_flagship_api_feature_parity(tmp_path, monkeypatch):
    monkeypatch.setattr(main, 'feed', ReplayMatchFeed('1370353'))
    ai = GeminiService()
    ai.client = None
    monkeypatch.setattr(main, 'ai_service', ai)
    monkeypatch.setattr(main, 'catchup_service', CatchUpService(
        CheckpointStore(str(tmp_path / 'checkpoints.sqlite')), CatchUpAIService(api_key='')))
    assert DEFAULT_MATCH_ID == '1529297'
    library = build_library()
    assert library['featured']['match_id'] == DEFAULT_MATCH_ID
    assert {'1370353', '1529297'} <= {m['match_id'] for m in library['catalog']}
    with TestClient(main.app) as api:
        with api.websocket_connect('/ws/live') as ws:
            assert ws.receive_json()['data']['match_id'] == '1370353'
            selected = api.post('/api/simulation/select-match', params={'match_id': DEFAULT_MATCH_ID}).json()
            assert selected['demo_entry'] == {'over': 18, 'innings': 2}
            assert ws.receive_json()['state']['match_id'] == DEFAULT_MATCH_ID
            state = api.post('/api/simulation/jump', params=selected['demo_entry']).json()['state']
            assert ws.receive_json()['state']['runs'] == 149
            assert (state['runs_needed'], state['balls_remaining']) == (18, 12)
            assert api.get('/api/matches/current/catchup').json()['headline']
            twin = api.get('/api/matches/current/match-twin').json()
            assert twin['similar_matches']
            assert all(m['match_id'] != DEFAULT_MATCH_ID and m['match_date'] < '2026-05-10' for m in twin['similar_matches'])
            assert api.get('/api/matches/current/head-to-head', params={'batter':'V Kohli','bowler':'JJ Bumrah'}).json()['balls_faced'] > 0
            card = api.get('/api/matches/current/catch-up').json()
            assert card['validation']['passed'] and card['turning_points']
            saved = api.post('/api/checkpoints', json={'label':'demo'}).json()
            step = api.post('/api/simulation/step').json()
            assert ws.receive_json()['type'] == 'BALL_UPDATE'
            recap = api.get('/api/matches/current/catch-up', params={'mode':'since_last_checked','checkpoint_id':saved['checkpoint_id']}).json()
            assert recap['window']['deliveries_covered'] == 1
            # Inspector resolves real delivery facts rather than trusting reconstructed UI fields.
            delivery = step['delivery']
            delivery['dismissal_kind'] = 'invented'
            assert api.post('/api/matches/current/moment-explainer', json=delivery).status_code == 200
            api.post('/api/simulation/reset')
            assert ws.receive_json()['state']['runs'] == 0
            assert api.post('/api/matches/current/moment-explainer', json=delivery).status_code == 404


def test_reset_cancels_playback():
    async def check():
        f = ReplayMatchFeed('1529297')
        f.play()
        f.pause()
        f.reset()
        await asyncio.sleep(0)
        assert not f.is_playing and f.current_index == 0
    asyncio.run(check())
