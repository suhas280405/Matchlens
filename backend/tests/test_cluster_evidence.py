from backend.app.engine.replay_feed import ReplayMatchFeed
from backend.app.catchup.events import extract_events
from backend.app.catchup.context import build_context
from backend.app.catchup.ai import fallback_narrative, validate_narrative
from backend.app.catchup.models import KeyMoment


def test_cluster_includes_both_dismissed_batters_without_relaxing_attribution():
    feed = ReplayMatchFeed('1529297')
    events = extract_events(feed.match_info, feed.deliveries, 0, 31)
    cluster = next(e for e in events if e.kind == 'wicket_cluster')
    assert {'RG Sharma', 'SA Yadav'} <= set(cluster.players)
    context = build_context(feed.match_info, feed.deliveries, 0, 31)
    narrative = fallback_narrative(context)
    narrative.key_moments = [KeyMoment(event_id=cluster.event_id,
        why_it_mattered='RG Sharma and SA Yadav were dismissed in this over.')]
    assert validate_narrative(narrative, context).passed
    narrative.key_moments[0].why_it_mattered = 'RD Rickelton was dismissed in this over.'
    assert not validate_narrative(narrative, context).passed
