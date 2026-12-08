import { useEffect, useReducer, useRef } from 'react';
import { fetchCatchUpCard, fetchCheckpoints, saveViewingCheckpoint, explainMoment, fetchHeadToHead } from './api';

const initial = { card: null, mode: 'get_me_up_to_speed', checkpointId: null, checkpoints: [], loadingCheckpoints: true, error: '', busy: false, saving: false, confirmation: '', explanation: null, explanationKey: '', matchup: null };

// One request lane per explicit action. Navigation/reset invalidates results;
// ordinary delivery updates leave pinned windows and selections intact.
export default function useFeaturedAssistance(state, view, moment) {
  const epoch = `${state.match_id}:${state.replay?.stream_id}:${state.replay?.generation}`;
  const [data, patch] = useReducer((old, next) => ({ ...old,
    ...(next.epoch && next.epoch !== old.epoch ? { card: null, explanation: null, matchup: null, confirmation: '' } : {}), ...next }), { ...initial, epoch });
  const requests = useRef(new Map());
  const momentKey = view === 'moment' && moment ? `${moment.innings}:${moment.over}:${moment.ball}` : '';

  useEffect(() => {
    const lanes = requests.current;
    patch({ epoch, busy: false, saving: false, error: '' });
    return () => { lanes.forEach(c => c.abort()); lanes.clear(); };
  }, [epoch, view, momentKey]);

  useEffect(() => {
    const controller = new AbortController();
    fetchCheckpoints(state.match_id, 20, { signal: controller.signal }).then(list => {
      if (!controller.signal.aborted) patch({ loadingCheckpoints: false, checkpoints: list, checkpointId: list[0]?.checkpoint_id, mode: list.length ? 'since_last_checked' : 'get_me_up_to_speed' });
    }).catch(error => { if (!controller.signal.aborted) patch({ loadingCheckpoints: false, error: error.message }); });
    return () => controller.abort();
  }, [state.match_id]);

  async function run(lane, work) {
    if (requests.current.size) return;
    const controller = new AbortController();
    requests.current.set(lane, controller);
    const timer = setTimeout(() => controller.abort('timeout'), 35000);
    patch({ error: '', [lane === 'save' ? 'saving' : 'busy']: true });
    try {
      const result = await work(controller.signal);
      if (!controller.signal.aborted && requests.current.get(lane) === controller) patch(result);
    } catch (error) {
      if (requests.current.get(lane) === controller) patch({ error: controller.signal.aborted ? 'The request timed out. Try again.' : error.message });
    } finally {
      clearTimeout(timer);
      if (requests.current.get(lane) === controller) {
        requests.current.delete(lane);
        patch({ [lane === 'save' ? 'saving' : 'busy']: false });
      }
    }
  }

  const checkpoint = data.checkpoints[0];
  const currentEpoch = data.epoch === epoch;
  return {
    ...data,
    card: currentEpoch ? data.card : null,
    explanation: currentEpoch && data.explanationKey === momentKey ? data.explanation : null,
    matchup: currentEpoch && data.explanationKey === momentKey ? data.matchup : null,
    changeMode(mode) {
      requests.current.get('content')?.abort(); requests.current.delete('content');
      patch({ mode, checkpointId: mode === 'since_last_checked' ? checkpoint?.checkpoint_id : null, card: null, busy: false, error: '' });
    },
    build() {
      const toIndex = state.replay.position;
      return run('content', async signal => {
        const card = await fetchCatchUpCard(data.mode, data.mode === 'since_last_checked' ? (data.checkpointId || checkpoint?.checkpoint_id) : null, { toIndex, refresh: Boolean(data.card), signal });
        if (card.match_id !== state.match_id || card.window?.to_index > toIndex) throw new Error('Replay changed. Build the catch-up again.');
        return { card };
      });
    },
    save() {
      const position = state.replay.position;
      return run('save', async signal => {
        const saved = await saveViewingCheckpoint({ matchId: state.match_id, deliveryIndex: position, label: `Over ${state.overs_completed}` }, { signal });
        return { card: null, checkpointId: saved.checkpoint_id, checkpoints: [saved, ...data.checkpoints.filter(c => c.checkpoint_id !== saved.checkpoint_id)], confirmation: `Saved checkpoint at ${saved.position} (delivery position ${position}).` };
      });
    },
    explain() {
      if (!moment) return;
      return run('content', async signal => {
        const payload = { ...moment, match_id: state.match_id, innings: moment.innings || state.current_innings };
        const [explanation, matchup] = await Promise.all([explainMoment(payload, { signal }), fetchHeadToHead(payload.batter, payload.bowler, { signal })]);
        return { explanation, matchup, explanationKey: momentKey };
      });
    },
  };
}
