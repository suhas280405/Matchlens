"""Comparison is opt-in, bounded, and cannot replace the production AI path."""
import asyncio
import json
import io
import time

import pytest
from fastapi.testclient import TestClient

from backend.app.ai import comparison as module
from backend.app.catchup.ai import fallback_narrative
from backend.app.catchup.context import build_context
from backend.app.engine.replay_feed import ReplayMatchFeed
import backend.app.main as main


@pytest.fixture
def setup(monkeypatch):
    feed = ReplayMatchFeed('1529297')
    feed.jump_to_delivery(238)
    request = module.ComparisonRequest(match_id=feed.match_id, stream_id=feed.stream_id,
        generation=feed.generation, from_index=225, to_index=238)
    context = build_context(feed.match_info, feed.deliveries, from_index=225, to_index=238,
        mode='since_last_checked', current_state=feed.get_current_state())
    raw = fallback_narrative(context).model_dump_json()
    monkeypatch.setattr(module, 'GEMINI_API_KEY', 'configured-test-only')
    monkeypatch.setattr(module, 'GROQ_API_KEY', 'configured-test-only')
    return feed, request, raw


def test_same_prompt_cached_calls_and_unchanged_replay(setup, monkeypatch):
    feed, request, raw = setup
    prompts = []
    def generate(prompt):
        prompts.append(prompt)
        return raw
    monkeypatch.setattr(module, '_gemini', generate)
    monkeypatch.setattr(module, '_groq', generate)
    service = module.AIComparisonService()
    before = feed.get_current_state().model_dump()
    async def run():
        result = await service.compare(feed, request)
        cached = await service.compare(feed, request)
        return result, cached
    result, cached = asyncio.run(run())
    assert len(prompts) == 2 and prompts[0] == prompts[1]
    assert [r['status'] for r in result['results']] == ['accepted', 'accepted']
    assert cached['cached'] is True
    assert result['to_index'] == 238 and len(result['prompt_sha256']) == 64
    assert feed.get_current_state().model_dump() == before
    assert all(e['event_id'] for e in result['evidence'])


def test_rejected_or_invalid_answers_never_become_accepted_fallbacks(setup, monkeypatch):
    feed, request, raw = setup
    invalid_fact = json.loads(raw)
    invalid_fact['summary'] = 'The score became 9999999.'
    monkeypatch.setattr(module, '_gemini', lambda _: json.dumps(invalid_fact))
    monkeypatch.setattr(module, '_groq', lambda _: 'not JSON')
    result = asyncio.run(module.AIComparisonService().compare(feed, request))
    assert [r['status'] for r in result['results']] == ['rejected', 'invalid_response']
    assert all(r['narrative'] is None for r in result['results'])
    assert result['results'][0]['issues']


def test_one_provider_failure_does_not_discard_other_answer_or_expose_secrets(setup, monkeypatch):
    feed, request, raw = setup
    def fail(_):
        raise RuntimeError('secret-key=do-not-expose')
    monkeypatch.setattr(module, '_gemini', lambda _: raw)
    monkeypatch.setattr(module, '_groq', fail)
    service = module.AIComparisonService()
    result = asyncio.run(service.compare(feed, request))
    assert [r['status'] for r in result['results']] == ['accepted', 'error']
    assert 'do-not-expose' not in json.dumps(result)
    assert not service.cache  # Provider errors can be retried.


def test_missing_keys_and_timeouts_are_explicit(setup, monkeypatch):
    feed, request, raw = setup
    monkeypatch.setattr(module, 'GROQ_API_KEY', '')
    monkeypatch.setattr(module, 'COMPARISON_TIMEOUT_SECONDS', 0.01)
    def slow(_):
        time.sleep(0.03)
        return raw
    monkeypatch.setattr(module, '_gemini', slow)
    result = asyncio.run(module.AIComparisonService().compare(feed, request))
    assert [r['status'] for r in result['results']] == ['timeout', 'unconfigured']


def test_duplicate_requests_share_one_generation(setup, monkeypatch):
    feed, request, _ = setup
    service = module.AIComparisonService()
    calls = []
    async def generate(provider, context, prompt):
        calls.append(provider)
        await asyncio.sleep(0)
        return {'provider': provider, 'status': 'accepted'}
    monkeypatch.setattr(service, '_run_provider', generate)
    async def run():
        return await asyncio.gather(service.compare(feed, request), service.compare(feed, request))
    results = asyncio.run(run())
    assert calls == ['gemini', 'groq']
    assert results[0] == results[1]


def test_endpoint_rejects_future_windows_and_retired_epochs_without_calls(setup, monkeypatch):
    feed, request, _ = setup
    monkeypatch.setattr(main, 'feed', feed)
    client = TestClient(main.app)
    body = request.model_dump()
    assert client.post('/api/matches/current/ai-comparison', json={**body, 'to_index':239}).status_code == 400
    assert client.post('/api/matches/current/ai-comparison', json={**body, 'from_index':238}).status_code == 400
    assert client.post('/api/matches/current/ai-comparison', json={**body, 'generation':feed.generation + 1}).status_code == 409
    assert client.post('/api/matches/current/ai-comparison', json={**body, 'match_id':'other'}).status_code == 409
    status = client.get('/api/ai/comparison-status').json()
    assert status['default_provider'] == 'gemini'
    assert 'configured-test-only' not in json.dumps(status)


def test_groq_transport_identifies_client_and_uses_bounded_json_mode(monkeypatch):
    captured = {}
    def respond(request, timeout):
        captured.update(headers=dict(request.header_items()), body=json.loads(request.data), timeout=timeout)
        return io.StringIO(json.dumps({'choices':[{'message':{'content':'{}'}}]}))
    monkeypatch.setattr(module.urllib.request, 'urlopen', respond)
    assert module._groq('same prompt') == '{}'
    assert captured['headers']['User-agent'] == 'MatchLens/1.0'
    assert captured['body']['messages'][0]['content'] == 'same prompt'
    assert captured['body']['response_format'] == {'type': 'json_object'}
    assert captured['timeout'] == 25
