"""Pending final P0 regression run."""
from backend.app.catchup.ai import fallback_narrative, validate_narrative
from backend.app.catchup.context import build_context
from backend.app.engine.replay_feed import ReplayMatchFeed


def test_wrong_target_is_rejected_even_when_number_exists_elsewhere():
    f = ReplayMatchFeed('1529297')
    f.jump_to_over(18, 2)
    c = build_context(f.match_info, f.deliveries, 0, f.current_index)
    n = fallback_narrative(c)
    n.summary = 'Royal Challengers Bengaluru are chasing 166 against Mumbai Indians.'
    assert any('wrong chase target' in i for i in validate_narrative(n, c).issues)


def test_empty_event_explanation_is_rejected():
    f = ReplayMatchFeed('1529297')
    f.jump_to_over(18, 2)
    c = build_context(f.match_info, f.deliveries, 0, f.current_index)
    n = fallback_narrative(c)
    n.key_moments[0].why_it_mattered = ''
    assert not validate_narrative(n, c).passed
