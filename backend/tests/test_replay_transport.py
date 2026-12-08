"""Replay HTTP/socket coordination; uses recorded data, never model calls."""
import asyncio

import pytest
from fastapi.testclient import TestClient

import backend.app.main as main
from backend.app.engine.replay_feed import ReplayMatchFeed


@pytest.fixture
def replay_api(monkeypatch):
    feed = ReplayMatchFeed('1529297')
    feed.jump_to_over(18, 2)
    monkeypatch.setattr(main, 'feed', feed)
    with TestClient(main.app) as client:
        yield client, feed
    feed.pause()


def headers(state):
    return {'X-MatchLens-Stream': state['replay']['stream_id'],
            'X-MatchLens-Generation': str(state['replay']['generation'])}


def test_snapshot_reconnect_and_compatible_fields(replay_api):
    client, feed = replay_api
    before = feed.get_current_state().model_dump()
    state = client.get('/api/matches/current/state').json()
    assert {key: state[key] for key in before} == before
    assert state['replay']['position'] == 238
    assert not state['replay']['is_playing']
    changed = client.post('/api/simulation/speed?multiplier=5', headers=headers(state)).json()['state']
    for _ in range(2):
        with client.websocket_connect('/ws/live') as ws:
            initial = ws.receive_json()
            assert initial['type'] == 'INIT_STATE'
            assert initial['data']['replay'] == changed['replay']


def test_step_broadcast_and_http_are_same_revision(replay_api):
    client, feed = replay_api
    with client.websocket_connect('/ws/live') as ws:
        initial = ws.receive_json()['data']
        result = client.post('/api/simulation/step?pause=true', headers=headers(initial)).json()
        message = ws.receive_json()
        assert message['type'] == 'BALL_UPDATE'
        assert message['state'] == result['state']
        assert message['delivery'] == result['delivery']
        assert result['state']['replay']['position'] == 239
        assert result['state']['replay']['revision'] > initial['replay']['revision']
        assert not result['state']['replay']['is_playing']
        assert feed.current_index == 239


def test_reset_epoch_rejects_old_commands_and_accepts_legacy(replay_api):
    client, feed = replay_api
    initial = client.get('/api/matches/current/state').json()
    with client.websocket_connect('/ws/live') as ws:
        ws.receive_json()
        result = client.post('/api/simulation/reset', headers=headers(initial)).json()['state']
        assert ws.receive_json()['state'] == result
    assert result['replay']['generation'] > initial['replay']['generation']
    assert result['replay']['position'] == 0
    assert result['replay']['revision'] > initial['replay']['revision']
    assert client.post('/api/simulation/step?pause=true', headers=headers(initial)).status_code == 409
    assert feed.current_index == 0
    # Old clients are not required to send conditional headers.
    assert client.post('/api/simulation/step').status_code == 200
    assert feed.current_index == 1


def test_control_messages_and_reconnect_during_play(replay_api):
    client, feed = replay_api
    feed.base_delay_seconds = 60
    with client.websocket_connect('/ws/live') as ws:
        initial = ws.receive_json()['data']
        played = client.post('/api/simulation/play', headers=headers(initial)).json()['state']
        assert played['replay']['is_playing']
        control = ws.receive_json()
        assert control['type'] == 'PLAYBACK_UPDATE'
        assert control['state']['replay'] == played['replay']
        assert ws.receive_json()['type'] == 'BALL_UPDATE'
    with client.websocket_connect('/ws/live') as ws:
        resumed = ws.receive_json()['data']
        assert resumed['replay']['is_playing'] and resumed['replay']['position'] == 239
        speed = client.post('/api/simulation/speed?multiplier=2', headers=headers(resumed)).json()['state']
        assert ws.receive_json()['state'] == speed
        stepped = client.post('/api/simulation/step?pause=true', headers=headers(speed)).json()['state']
        assert ws.receive_json()['state'] == stepped
        assert stepped['replay']['position'] == 240 and not stepped['replay']['is_playing']
        paused = client.post('/api/simulation/pause', headers=headers(stepped)).json()['state']
        assert ws.receive_json()['state'] == paused
        assert paused['replay']['speed'] == 2


def test_replaced_stream_rejects_previous_session(replay_api):
    client, _ = replay_api
    initial = client.get('/api/matches/current/state').json()
    selected = client.post('/api/simulation/select-match?match_id=1529297').json()['state']
    assert selected['replay']['stream_id'] != initial['replay']['stream_id']
    assert client.post('/api/simulation/play', headers=headers(initial)).status_code == 409
    assert not main.feed.is_playing


def test_final_over_extras_and_completion_metadata(replay_api):
    client, feed = replay_api
    client.post('/api/simulation/jump?over=19&innings=2')
    remaining = []
    for _ in range(10):
        state = client.post('/api/simulation/step?pause=true').json()['state']
        remaining.append(state['balls_remaining'])
    # Raw final-over fixture: wide, no-ball, single, two wides, dot, dot,
    # wide, six, single, two. Four illegal records consume no legal balls.
    assert remaining == [6, 6, 5, 5, 4, 3, 3, 2, 1, 0]
    assert (state['runs'], state['wickets'], state['winner']) == (167, 8, 'Royal Challengers Bengaluru')
    assert state['replay']['position'] == state['replay']['total_deliveries'] == 254
    assert not state['replay']['is_playing']
    end = client.post('/api/simulation/play').json()['state']
    assert not end['replay']['is_playing'] and end['replay']['position'] == 254


def test_reset_and_exact_seek_keep_transport_monotonic():
    async def check():
        feed = ReplayMatchFeed('1529297')
        feed.play()
        await asyncio.sleep(0)
        before = feed.snapshot()['replay']
        feed.reset()
        await asyncio.sleep(0)
        reset = feed.snapshot()['replay']
        assert reset['position'] == 0 and not reset['is_playing']
        assert reset['generation'] > before['generation'] and reset['revision'] > before['revision']
        feed.jump_to_delivery(238)
        seek = feed.snapshot()['replay']
        assert seek['position'] == 238 and seek['generation'] > reset['generation']
    asyncio.run(check())
