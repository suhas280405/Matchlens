import asyncio
import json
from collections import Counter
from pathlib import Path

import pytest

from backend.app.catchup.ai import CatchUpAIService
from backend.app.catchup.checkpoints import CheckpointStore
from backend.app.catchup.context import build_context
from backend.app.catchup.service import CatchUpService
from backend.app.engine.replay_feed import ReplayMatchFeed

REFERENCE = json.loads((Path(__file__).parent / 'fixtures/rcb_mi_2026_reference.json').read_text())


def save(f, store):
    s = f.get_current_state()
    d = f.deliveries[f.current_index - 1]
    return store.save(match_id=f.match_id, delivery_index=f.current_index,
                      innings=s.current_innings, over_num=d.over, ball_num=d.ball,
                      runs=s.runs, wickets=s.wickets, overs_completed=s.overs_completed)


@pytest.mark.parametrize('expected', REFERENCE['innings'])
def test_scorecard_figures(expected):
    f = ReplayMatchFeed(REFERENCE['match_id'])
    f.jump_to_over(20, expected['innings'])
    s = f.get_current_state()
    assert (s.runs, s.wickets) == (expected['runs'], expected['wickets'])
    for name, figures in expected['batters'].items():
        b = s.all_batters[name]
        assert [b.runs, b.balls] == figures, name
    for name, figures in expected['bowlers'].items():
        b = s.all_bowlers[name]
        assert [b.balls, b.runs, b.wickets, b.maidens] == figures, name
    raw = json.loads(Path('backend/data/sample_matches/1529297.json').read_text())
    extras = Counter()
    for o in raw['innings'][expected['innings'] - 1]['overs']:
        for d in o['deliveries']:
            extras.update(d.get('extras', {}))
    assert dict(extras) == expected['extras']
    context = build_context(f.match_info, f.deliveries, 0, f.current_index)
    summary = context.innings_summaries[-1]
    for line in summary.top_bowlers:
        name, figures = line.rsplit(' ', 1)
        expected_bowler = expected['bowlers'][name]
        assert figures == f'{expected_bowler[2]}/{expected_bowler[1]}'


def test_reference_positions_and_moments():
    f = ReplayMatchFeed(REFERENCE['match_id'])
    for innings, over, index, runs, wickets in REFERENCE['positions']:
        f.jump_to_over(over, innings)
        s = f.get_current_state()
        assert (f.current_index, s.runs, s.wickets) == (index, runs, wickets)
    for moment in REFERENCE['key_moments']:
        i = moment['event_index']
        f.jump_to_delivery(i)
        s = f.get_current_state()
        assert [s.runs, s.wickets] == moment['before']
        d = f.step_next()
        s = f.get_current_state()
        assert [s.runs, s.wickets] == moment['after']
        assert (d.batter, d.bowler, d.player_dismissed) == (moment['batter'], moment['bowler'], moment['player_out'])
    assert (s.target, s.overs_limit, s.winner) == (167, 20, REFERENCE['winner'])


@pytest.mark.parametrize('start_innings,start_over,end_innings,end_over', [
    (1, 7, 1, 12), (1, 19, 2, 2), (2, 18, 2, 20),
])
def test_checkpoint_contract(tmp_path, start_innings, start_over, end_innings, end_over):
    f = ReplayMatchFeed(REFERENCE['match_id'])
    store = CheckpointStore(str(tmp_path / 'checkpoints.sqlite'))
    service = CatchUpService(store, CatchUpAIService(api_key=''))
    f.jump_to_over(start_over, start_innings)
    checkpoint = save(f, store)
    f.jump_to_over(end_over, end_innings)
    end = f.current_index
    card = asyncio.run(service.build_card(f, mode='since_last_checked'))
    assert (card.window.from_index, card.window.to_index) == (checkpoint.delivery_index, end)
    assert card.window.deliveries_covered == end - checkpoint.delivery_index
    assert all(checkpoint.delivery_index <= p.event.delivery_index < end for p in card.turning_points)
    assert store.latest(f.match_id).model_dump() == checkpoint.model_dump()
    full = asyncio.run(service.build_card(f))
    assert full.window.from_index == 0
    assert store.latest(f.match_id).checkpoint_id == checkpoint.checkpoint_id
    if start_innings == 1 and start_over == 7:
        context = build_context(f.match_info, f.deliveries, checkpoint.delivery_index, end)
        assert (checkpoint.delivery_index, end) == (43, 74)
        assert sum(p.runs for p in context.phase_summaries) == 45
        assert card.window.overs_covered == 5.0


def test_empty_rewind_future_bounds_and_checkpoint_order(tmp_path):
    f = ReplayMatchFeed(REFERENCE['match_id'])
    store = CheckpointStore(str(tmp_path / 'checkpoints.sqlite'))
    class NoAI:
        async def synthesize(self, context):
            raise AssertionError('Empty intervals must not call Gemini')
    service = CatchUpService(store, NoAI())
    f.jump_to_over(12, 1)
    first = save(f, store)
    latest = save(f, store)
    assert store.list(f.match_id)[0].checkpoint_id == latest.checkpoint_id
    card = asyncio.run(service.build_card(f, mode='since_last_checked'))
    assert card.window.is_empty and 'nothing new' in card.note
    f.jump_to_over(7, 1)
    card = asyncio.run(service.build_card(f, mode='since_last_checked'))
    assert card.window.is_empty and 'before your saved checkpoint' in card.note
    assert card.narrative.headline == 'Replay is before your saved checkpoint'
    assert card.window.from_label == card.window.to_label
    assert store.latest(f.match_id).checkpoint_id == latest.checkpoint_id
    # Explicit future endpoints are bounded to what has actually been replayed.
    service.ai = CatchUpAIService(api_key='')
    card = asyncio.run(service.build_card(f, to_index=len(f.deliveries)))
    assert card.window.to_index == f.current_index


def test_final_over_equation_uses_legal_balls_only():
    f = ReplayMatchFeed(REFERENCE['match_id'])
    f.jump_to_over(19, 2)
    expected = [
        (153, 7, 14, 6), (154, 7, 13, 6), (155, 7, 12, 5),
        (157, 7, 10, 5), (157, 7, 10, 4), (157, 8, 10, 3),
        (158, 8, 9, 3), (164, 8, 3, 2), (165, 8, 2, 1), (167, 8, 0, 0),
    ]
    for i, values in enumerate(expected):
        f.step_next()
        s = f.get_current_state()
        assert (s.runs, s.wickets, s.runs_needed, s.balls_remaining) == values
        assert (s.status == 'COMPLETED') == (i == len(expected) - 1)
        if s.balls_remaining:
            assert s.rrr == round(s.runs_needed * 6 / s.balls_remaining, 2)


def test_returning_payload_contains_only_missed_evidence():
    from backend.app.catchup.ai import prompt_payload
    f = ReplayMatchFeed(REFERENCE['match_id'])
    f.jump_to_over(7, 1)
    start = f.current_index
    f.jump_to_over(12, 1)
    c = build_context(f.match_info, f.deliveries, start, f.current_index,
                      mode='since_last_checked')
    p = prompt_payload(c)
    assert c.innings_summaries == []
    assert c.match_notes == []  # first innings: no chase equation or lifetime player figures
    assert 'innings' not in p and 'state_before' not in p
    assert 'background_at_departure' in p and 'current_equation' in p
    assert sum(phase['runs'] for phase in p['interval_evidence']['phases']) == 45
    assert all('missed deliveries only' in line for line in c.recent_overs)
    assert all(start <= e.delivery_index < f.current_index for e in c.events)
    full = build_context(f.match_info, f.deliveries, 0, f.current_index)
    assert full.innings_summaries  # optional full catch-up retains full history


def test_partial_over_does_not_import_watched_over_totals():
    from backend.app.catchup.events import extract_events
    f = ReplayMatchFeed(REFERENCE['match_id'])
    # Begin within the final over, after the wicket; full over costs 15 runs,
    # but only the closing deliveries are missed.
    events = extract_events(f.match_info, f.deliveries, 250, 254)
    assert events
    assert not any(e.kind in {'over_surge', 'wicket_cluster', 'maiden_over', 'pressure_swing'}
                   for e in events)
    c = build_context(f.match_info, f.deliveries, 250, 254, mode='since_last_checked')
    assert sum(p.runs for p in c.phase_summaries) == 10
