"""Exercise real HTTP/socket routes, existing engines and per-browser ownership."""
from contextlib import ExitStack
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from backend.app import main, sessions
from backend.app.catchup.ai import CatchUpAIService, fallback_narrative, validate_narrative
from backend.app.catchup.context import build_context
from backend.app.engine.replay_feed import ReplayMatchFeed


@pytest.fixture
def isolated(monkeypatch, tmp_path):
    registry = sessions.SessionRegistry()
    monkeypatch.setattr(sessions, 'registry', registry)
    monkeypatch.setenv('CHECKPOINT_DB_PATH', str(tmp_path / 'checkpoints.sqlite'))
    calls = []
    async def grounded(self, context):
        calls.append(context)
        narrative = fallback_narrative(context)
        return narrative, validate_narrative(narrative, context)
    monkeypatch.setattr(CatchUpAIService, 'synthesize', grounded)
    with TestClient(main.app) as client:
        yield client, registry, calls
    for session in registry.sessions.values():
        session.feed.pause()


def identity():
    key = str(uuid4())
    return key, {'X-MatchLens-Session': key}


def test_four_replays_and_websocket_broadcasts_are_independent(isolated):
    client, registry, _ = isolated
    viewers = [identity() for _ in range(4)]
    with ExitStack() as stack:
        sockets = [stack.enter_context(client.websocket_connect('/ws/live?session='+key)) for key, _ in viewers]
        initials = [socket.receive_json()['data'] for socket in sockets]
        assert len({state['replay']['stream_id'] for state in initials}) == 4
        for i, ((key, headers), socket) in enumerate(zip(viewers, sockets)):
            position = [31, 100, 238, 244][i]
            result = client.post('/api/simulation/seek', params={'delivery_index':position}, headers=headers)
            assert result.status_code == 200
            # If another viewer's messages leaked, this would read the wrong queued update.
            assert socket.receive_json()['state']['replay']['position'] == position
            result = client.post('/api/simulation/speed', params={'multiplier':i+1}, headers=headers)
            assert socket.receive_json()['state']['replay']['speed'] == i+1
        for i, (_, headers) in enumerate(viewers):
            state = client.get('/api/matches/current/state', headers=headers).json()
            assert state['replay']['position'] == [31, 100, 238, 244][i]
            assert state['replay']['speed'] == i+1
        a, b = viewers[:2]
        foreign = {**a[1], 'X-MatchLens-Stream':initials[1]['replay']['stream_id']}
        assert client.post('/api/simulation/step', headers=foreign).status_code == 409
        client.post('/api/simulation/reset', headers=a[1])
        assert sockets[0].receive_json()['state']['replay']['position'] == 0
        # Select-match replacement retains only A's socket and does not replace B's feed.
        client.post('/api/simulation/select-match?match_id=1529297', headers=a[1])
        assert sockets[0].receive_json()['state']['replay']['position'] == 0
        client.post('/api/simulation/step', headers=b[1])
        assert sockets[1].receive_json()['state']['replay']['position'] == 101
        assert client.get('/api/matches/current/state', headers=a[1]).json()['replay']['position'] == 0


def test_checkpoints_recaps_caches_and_analysis_keep_existing_logic(isolated):
    client, registry, calls = isolated
    a, b = identity(), identity()
    for headers in (a[1], b[1]):
        client.post('/api/simulation/seek?delivery_index=31', headers=headers)
    saved = client.post('/api/checkpoints', headers=a[1], json={'label':'A only'}).json()
    assert client.get('/api/checkpoints', headers=b[1]).json() == []
    # Supplying a different viewer header cannot cross a browser session boundary.
    assert client.get('/api/checkpoints', headers={**b[1], 'X-MatchLens-Viewer':a[0]}).json() == []
    assert not client.delete('/api/checkpoints/'+saved['checkpoint_id'], headers=b[1]).json()['deleted']
    client.post('/api/simulation/step', headers=a[1])
    card = client.get('/api/matches/current/catch-up?mode=since_last_checked', headers=a[1]).json()
    assert (card['window']['from_index'],card['window']['to_index']) == (31,32)
    assert card['checkpoint']['checkpoint_id'] == saved['checkpoint_id']
    # Full-match facts and prompt context equal the original deterministic pipeline.
    baseline = ReplayMatchFeed('1529297'); baseline.jump_to_delivery(31)
    expected = build_context(baseline.match_info, baseline.deliveries, 0,31,
                             current_state=baseline.get_current_state()).model_dump()
    full = '/api/matches/current/catch-up?mode=get_me_up_to_speed&from_index=0&to_index=31'
    client.get(full, headers=a[1]); client.get(full, headers=b[1])
    assert calls[-1].model_dump() == expected
    assert calls[-2].model_dump() == expected
    count = len(calls)
    client.get(full, headers=a[1]); assert len(calls) == count
    client.get(full+'&refresh=true', headers=a[1]); assert len(calls) == count+1
    assert registry.sessions[a[0]].catchup is not registry.sessions[b[0]].catchup
    assert registry.sessions[a[0]].comparison is not registry.sessions[b[0]].comparison
    # Future deliveries cannot be explained using another viewer's progress.
    future = baseline.deliveries[31].model_dump()
    assert client.post('/api/matches/current/moment-explainer', headers=b[1], json=future).status_code == 404
    assert client.get('/api/matches/current/analyst-cache', headers=b[1]).status_code == 200
    client.delete('/api/checkpoints/'+saved['checkpoint_id'], headers=a[1])
    assert client.get('/api/checkpoints', headers=a[1]).json() == []


def test_idle_cleanup_preserves_active_users_and_bounds_capacity(monkeypatch,tmp_path):
    monkeypatch.setenv('CHECKPOINT_DB_PATH', str(tmp_path/'store.sqlite'))
    now = [0]
    registry = sessions.SessionRegistry(max_sessions=2,idle_seconds=10,clock=lambda:now[0])
    a = registry.acquire(str(uuid4())); b = registry.acquire(str(uuid4()))
    registry.release(a); now[0] = 11
    c = registry.acquire(str(uuid4()))
    assert a.identity not in registry.sessions
    assert b.identity in registry.sessions
    with pytest.raises(RuntimeError): registry.acquire(str(uuid4()))
    registry.release(b); registry.release(c)


def test_invalid_identity_is_rejected_and_legacy_api_remains_supported(isolated):
    client, _, _ = isolated
    assert client.get('/api/health',headers={'X-MatchLens-Session':'bad'}).status_code == 400
    assert client.get('/api/health').status_code == 200


def test_play_pause_and_reconnect_keep_browser_progress(isolated):
    client, _, _ = isolated
    a, b = identity(), identity()
    client.post('/api/simulation/seek?delivery_index=238', headers=a[1])
    client.post('/api/simulation/seek?delivery_index=31', headers=b[1])
    client.post('/api/simulation/play', headers=a[1])
    client.post('/api/simulation/pause', headers=a[1])
    other = client.get('/api/matches/current/state', headers=b[1]).json()
    assert other['replay']['position'] == 31 and not other['replay']['is_playing']
    for _ in range(2):
        with client.websocket_connect('/ws/live?session='+b[0]) as ws:
            assert ws.receive_json()['data']['replay'] == other['replay']
