"""Regression for the MI 28/3 recap rejecting B Kumar's recorded 3/10."""
import asyncio

import pytest

from backend.app.catchup.ai import CatchUpAIService, fallback_narrative, validate_narrative
from backend.app.catchup.checkpoints import CheckpointStore
from backend.app.catchup.context import build_context
from backend.app.catchup.service import CatchUpService
from backend.app.catchup.models import KeyMoment
from backend.app.engine.replay_feed import ReplayMatchFeed


@pytest.fixture(params=[(20, '28/3 (3.1 ov)'), (22, '29/3 (3.3 ov)')])
def early_match(request):
    index, position = request.param
    feed = ReplayMatchFeed('1529297')
    feed.jump_to_delivery(index)
    context = build_context(feed.match_info, feed.deliveries, 0, index,
                            current_state=feed.get_current_state())
    assert context.state_now.label == f'Mumbai Indians {position}'
    return feed, context


@pytest.mark.parametrize('description', [
    'B Kumar 3/10', "B Kumar's 3/10", 'B Kumar has figures of 3/10',
    'B Kumar returned 3/10', 'JR Hazlewood has 0/16',
])
def test_recorded_bowling_figures_are_not_team_scores(early_match, description):
    _, context = early_match
    narrative = fallback_narrative(context)
    narrative.summary = f'{description} helped shape the early powerplay.'
    validation = validate_narrative(narrative, context)
    assert validation.passed, validation.issues


@pytest.mark.parametrize('description', [
    'Mumbai Indians reached 3/10', 'B Kumar returned 3/11',
    'JR Hazlewood returned 3/10', 'B Kumar watched Mumbai Indians reach 3/10',
])
def test_invented_scores_or_misattributed_figures_still_fail(early_match, description):
    _, context = early_match
    narrative = fallback_narrative(context)
    narrative.summary = f'{description} during the early powerplay.'
    validation = validate_narrative(narrative, context)
    assert not validation.passed
    assert any('unverified score pair' in issue for issue in validation.issues)


def test_valid_ai_card_is_accepted_and_cached_without_moving_replay(early_match, tmp_path, monkeypatch):
    feed, context = early_match
    narrative = fallback_narrative(context)
    narrative.summary = f"B Kumar's 3/10 left the match at {context.state_now.label}."
    ai = CatchUpAIService(api_key='test-only-no-network')
    calls = []
    def generate(_):
        calls.append(True)
        return narrative.model_dump_json()
    monkeypatch.setattr(ai, '_generate', generate)
    service = CatchUpService(CheckpointStore(str(tmp_path / 'checkpoints.sqlite')), ai)
    before = feed.get_current_state().model_dump()
    first = asyncio.run(service.build_card(feed))
    cached = asyncio.run(service.build_card(feed))
    assert first.validation.source == 'gemini'
    assert first.validation.passed
    assert first.narrative == narrative
    assert cached.generated_at == first.generated_at
    assert len(calls) == 1
    assert feed.get_current_state().model_dump() == before


@pytest.mark.parametrize('invalid_summary', [False, True])
def test_invalid_event_explanation_is_replaced_but_summary_still_validated(early_match, monkeypatch, invalid_summary):
    _, context = early_match
    narrative = fallback_narrative(context)
    cluster = next(e for e in context.events if e.kind == 'wicket_cluster')
    narrative.summary = ('Mumbai Indians reached 999999/3 during the powerplay.' if invalid_summary
                         else 'B Kumar has taken 3 wickets for 10 runs in the powerplay.')
    narrative.key_moments = [KeyMoment(event_id=cluster.event_id,
        why_it_mattered='B Kumar has taken 3 wickets for 10 runs in the powerplay.')]
    ai = CatchUpAIService(api_key='test-only-no-network')
    monkeypatch.setattr(ai, '_generate', lambda _: narrative.model_dump_json())
    result, validation = asyncio.run(ai.synthesize(context))
    assert validation.source == ('fallback' if invalid_summary else 'gemini')
    if not invalid_summary:
        assert result.summary == narrative.summary
        assert result.key_moments[0].why_it_mattered == cluster.narrative_hint
        assert validation.passed
