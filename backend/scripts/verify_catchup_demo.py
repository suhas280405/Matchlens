"""Manual live-Gemini acceptance check for the flagship; never run by pytest."""
import asyncio
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from backend.app.catchup.ai import CatchUpAIService
from backend.app.catchup.checkpoints import CheckpointStore
from backend.app.catchup.service import CatchUpService
from backend.app.engine.replay_feed import ReplayMatchFeed


async def run():
    results = []
    with TemporaryDirectory() as directory:
        store = CheckpointStore(str(Path(directory) / 'checkpoints.sqlite'))
        ai = CatchUpAIService()
        if not ai.enabled:
            raise RuntimeError('GEMINI_API_KEY is not configured')
        service = CatchUpService(store, ai)
        for label, start, end in [
            ('first_innings_7_to_12', (7, 1), (12, 1)),
            ('across_innings_break', (19, 1), (2, 2)),
            ('closing_two_overs', (18, 2), (20, 2)),
        ]:
            f = ReplayMatchFeed('1529297')
            f.jump_to_over(*start)
            s = f.get_current_state()
            d = f.deliveries[f.current_index - 1]
            cp = store.save(match_id=f.match_id, delivery_index=f.current_index,
                            innings=s.current_innings, over_num=d.over, ball_num=d.ball,
                            runs=s.runs, wickets=s.wickets, overs_completed=s.overs_completed)
            f.jump_to_over(*end)
            card = await service.build_card(f, mode='since_last_checked', checkpoint_id=cp.checkpoint_id)
            results.append({'scenario': label, 'card': card.model_dump(mode='json')})
            print(label, card.validation.model_dump(), card.narrative.summary, flush=True)
    output = Path('docs/catch_up_live_verification.json')
    output.write_text(json.dumps(results, indent=2) + '\n', encoding='utf-8')
    print('Saved', output, flush=True)


if __name__ == '__main__':
    asyncio.run(run())
