import pytest

from backend.app.catchup.events import extract_events
from backend.app.engine.replay_feed import ReplayMatchFeed


@pytest.mark.parametrize('match_id', ['1529297', '1370353', '1181768'])
def test_over_events_cover_the_whole_over(match_id):
    feed = ReplayMatchFeed(match_id)
    events = extract_events(feed.match_info, feed.deliveries)
    for event in events:
        if event.kind not in {'over_surge', 'wicket_cluster', 'maiden_over', 'pressure_swing'}:
            continue
        records = [d for d in feed.deliveries if (d.innings, d.over) == (event.innings, event.over)]
        assert event.score_after.runs - event.score_before.runs == sum(d.runs_total for d in records)
        assert event.score_after.wickets - event.score_before.wickets == sum(d.is_wicket for d in records)
        assert event.score_before.innings == event.score_after.innings


def test_final_over_positions_and_span():
    feed = ReplayMatchFeed('1529297')
    events = extract_events(feed.match_info, feed.deliveries, 238)
    six = next(e for e in events if e.event_id == 'six-251')
    assert six.position_label == '19.4'
    assert '19.4' in six.narrative_hint and '20.8' not in six.narrative_hint
    surge = next(e for e in events if e.event_id == 'over_surge-253')
    assert (surge.score_before.runs, surge.score_after.runs) == (152, 167)
    assert '152/7' in surge.narrative_hint
    assert surge.score_after.runs - surge.score_before.runs == 15
    # A checkpoint partway through the over must still omit its aggregate.
    partial = extract_events(feed.match_info, feed.deliveries, 250)
    assert not any(e.kind == 'over_surge' for e in partial)
