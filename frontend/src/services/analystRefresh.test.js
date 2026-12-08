import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Exercise the application's actual loader/effect without mounting its media UI.
const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const loader = app.slice(app.indexOf('  const loadAnalystData ='), app.indexOf('  const loadCheckpoints ='));
const effect = app.slice(app.indexOf('  // A seek starts'), app.indexOf('  // Live replay stream'));
const state = (generation, position = 211) => ({ match_id: '1529297', current_innings: 2,
  legal_balls_bowled: 84, replay: { stream_id: 'demo', generation, position },
  striker: { name: 'KH Pandya' }, current_bowler: { name: 'RA Bawa' } });

test('jumping in an already-open Analyst view reloads; playback-only renders do not', () => {
  let previous, calls = 0;
  const context = { screen: 'match', viewMode: 'analyst', matchState: state(1),
    loadAnalystData: () => calls++,
    useEffect: (work, deps) => {
      if (!previous || deps.some((d, i) => !Object.is(d, previous[i]))) work();
      previous = deps;
    } };
  const render = () => runInNewContext(effect, context);
  render(); assert.equal(calls, 1);
  context.matchState = { ...state(1), is_playing: true };
  render(); assert.equal(calls, 1);
  context.matchState = state(2); // Same cursor, new seek generation.
  render(); assert.equal(calls, 2);
  context.matchState = state(2, 212);
  render(); assert.equal(calls, 3);
});

test('failed matchup leaves history usable; late responses cannot overwrite the newer cursor', async () => {
  const pending = [];
  const shown = [];
  const context = { useCallback: fn => fn, replayContextRef: { current: { version: 1 } },
    analystRequestRef: { current: 0 }, console,
    fetchMatchTwin: () => new Promise(resolve => pending.push(resolve)),
    fetchHeadToHead: async () => { throw new Error('Unavailable matchup'); },
    setMatchTwin: value => shown.push(value), setH2h: () => {} };
  runInNewContext(`${loader}\nthis.load = loadAnalystData;`, context);
  const first = context.load(state(1));
  const next = context.load(state(1, 212));
  pending[1]({ cursor: 212 }); await next;
  pending[0]({ cursor: 211 }); await first;
  assert.equal(shown.length, 1);
  assert.equal(shown[0].cursor, 212);
  const oldEpoch = context.load(state(1));
  context.replayContextRef.current.version++;
  pending[2]({ cursor: 211 }); await oldEpoch;
  assert.equal(shown.length, 1);
});
