import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Exercise the actual controller with deterministic hook storage and deferred
// services. No browser, model call, backend mutation or extra test dependency.
const source = readFileSync(new URL('./useFeaturedAssistance.js', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/gm, '')
  .replace('export default function', 'function');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const state = (position = 238, generation = 1) => ({ match_id: '1529297',
  replay: { position, stream_id: 'test', generation }, overs_completed: '18.0', current_innings: 2 });
const card = (to = 238) => ({ match_id: '1529297', window: { to_index: to } });

function harness(overrides = {}) {
  const slots = [], effects = [], timers = new Map();
  let cursor = 0, timerId = 0;
  const useReducer = (reducer, initial) => {
    const index = cursor++;
    slots[index] ??= { value: initial };
    return [slots[index].value, patch => { slots[index].value = reducer(slots[index].value, patch); }];
  };
  const useEffect = (work, deps) => {
    const index = cursor++, previous = slots[index];
    if (!previous || deps.some((value, i) => value !== previous.deps[i])) {
      effects.push(() => { previous?.cleanup?.(); slots[index] = { deps, cleanup: work() }; });
    }
  };
  const useRef = initial => { const index = cursor++; return slots[index] ??= { current: initial }; };
  const context = { useReducer, useEffect, useRef, AbortController,
    setTimeout: callback => { timers.set(++timerId, callback); return timerId; },
    clearTimeout: id => timers.delete(id),
    fetchCheckpoints: async () => [], fetchCatchUpCard: async () => card(),
    saveViewingCheckpoint: async () => ({}), explainMoment: async () => ({}), fetchHeadToHead: async () => ({}),
    ...overrides };
  runInNewContext(`${source}\nthis.controller = useFeaturedAssistance;`, context);
  let args = [state(), 'catchup', null];
  return {
    render(...next) { if (next.length) args = next; cursor = 0; const value = context.controller(...args); effects.splice(0).forEach(fn => fn()); return value; },
    expire() { [...timers.values()].forEach(fn => fn()); },
    unmount() { slots.forEach(slot => slot.cleanup?.()); },
  };
}
const settle = async () => { await Promise.resolve(); await Promise.resolve(); };

test('explicit update regenerates a saved recap instead of reusing backend cache', async () => {
  const options = [];
  const h = harness({ fetchCatchUpCard: async (_m, _c, value) => { options.push(value); return card(); } });
  h.render(); await settle();
  await h.render().build();
  await h.render().build();
  assert.equal(options[0].refresh, false);
  assert.equal(options[1].refresh, true);
  h.unmount();
});

test('save pins the invoked position while replay advances and makes it the next reference', async () => {
  const pending = deferred(); let sent;
  const h = harness({ saveViewingCheckpoint: payload => { sent = payload; return pending.promise; } });
  h.render(); await settle();
  const saving = h.render().save();
  h.render(state(244), 'catchup', null);
  assert.equal(sent.deliveryIndex, 238); assert.equal(sent.matchId, '1529297');
  pending.resolve({ checkpoint_id: 'saved', position: '18.0' }); await saving;
  const data = h.render();
  assert.equal(data.checkpointId, 'saved'); assert.match(data.confirmation, /position 238/);
  h.unmount();
});

test('a recap stays pinned across forward updates and repeat viewing makes no new request', async () => {
  const pending = deferred(); let options, calls = 0;
  const h = harness({ fetchCatchUpCard: (_mode, _checkpoint, value) => { calls++; options = value; return pending.promise; } });
  h.render(); await settle(); const building = h.render().build();
  h.render(state(244), 'catchup', null);
  pending.resolve(card(238)); await building;
  assert.equal(options.toIndex, 238); assert.equal(h.render().card.window.to_index, 238);
  h.render(state(244), null, null); h.render(state(244), 'catchup', null);
  assert.equal(h.render().card.window.to_index, 238); assert.equal(calls, 1);
  h.unmount();
});

test('navigation cancels an old recap even when its service resolves after a newer request', async () => {
  const old = deferred(), next = deferred(); let count = 0, signal;
  const h = harness({ fetchCatchUpCard: (_m, _c, options) => { if (!count++) { signal = options.signal; return old.promise; } return next.promise; } });
  h.render(); await settle(); const first = h.render().build();
  h.render(state(), 'equation', null); assert.equal(signal.aborted, true);
  h.render(state(), 'catchup', null); const second = h.render().build();
  next.resolve({ ...card(), headline: 'current' }); await second;
  old.resolve({ ...card(), headline: 'obsolete' }); await first;
  assert.equal(h.render().card.headline, 'current'); h.unmount();
});

test('reset clears future content and ignores an obsolete response', async () => {
  const pending = deferred();
  const h = harness({ fetchCatchUpCard: () => pending.promise });
  h.render(); await settle(); const building = h.render().build();
  h.render(state(0, 2), 'catchup', null);
  pending.resolve(card(238)); await building;
  assert.equal(h.render().card, null); assert.equal(h.render().busy, false); h.unmount();
});

test('scope changes invalidate a late recap without generating on selection', async () => {
  const pending = deferred(); let calls = 0;
  const h = harness({ fetchCatchUpCard: () => { calls++; return pending.promise; } });
  h.render(); await settle(); const building = h.render().build();
  h.render().changeMode('since_last_checked'); pending.resolve(card()); await building;
  assert.equal(h.render().card, null); assert.equal(calls, 1); h.unmount();
});

test('selected moment remains pinned forward but a late different moment cannot replace it', async () => {
  const pending = deferred(); let sent;
  const h = harness({ explainMoment: payload => { sent = payload; return pending.promise; } });
  const moment = { innings: 2, over: 17, ball: 6, batter: 'Pandya', bowler: 'Ghazanfar' };
  h.render(state(), 'moment', moment); await settle(); const explaining = h.render().explain();
  h.render(state(244), 'moment', moment);
  pending.resolve({ moment_headline: 'Pinned' }); await explaining;
  assert.equal(sent.innings, 2); assert.equal(h.render().explanation.moment_headline, 'Pinned');
  h.render(state(244), 'moment', { ...moment, ball: 5 });
  assert.equal(h.render().explanation, null); h.unmount();
});

test('timeout releases controls, reports a local error and permits an explicit retry', async () => {
  let calls = 0;
  const h = harness({ fetchCatchUpCard: (_m, _c, { signal }) => { calls++; return new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  }); } });
  h.render(); await settle(); const building = h.render().build();
  h.expire(); await building;
  assert.match(h.render().error, /timed out/); assert.equal(h.render().busy, false);
  const retry = h.render().build(); h.expire(); await retry;
  assert.equal(calls, 2); h.unmount();
});

test('a delayed moment response cannot replace a newly selected delivery', async () => {
  const pending = deferred(); let signal;
  const h = harness({ explainMoment: (_payload, options) => { signal = options.signal; return pending.promise; } });
  const moment = { innings: 2, over: 17, ball: 6, batter: 'Pandya', bowler: 'Ghazanfar' };
  h.render(state(), 'moment', moment); await settle(); const explaining = h.render().explain();
  h.render(state(), 'moment', { ...moment, ball: 5 });
  assert.equal(signal.aborted, true);
  pending.resolve({ moment_headline: 'Obsolete' }); await explaining;
  assert.equal(h.render().explanation, null); h.unmount();
});

test('wrong-match/future-window responses are rejected and exit ignores late completion', async () => {
  for (const invalid of [{ ...card(), match_id: 'other' }, card(239)]) {
    const h = harness({ fetchCatchUpCard: async () => invalid });
    h.render(); await settle(); await h.render().build();
    assert.equal(h.render().card, null); assert.match(h.render().error, /Replay changed/); h.unmount();
  }
  const pending = deferred(); let signal;
  const h = harness({ fetchCatchUpCard: (_m, _c, options) => { signal = options.signal; return pending.promise; } });
  h.render(); await settle(); const building = h.render().build(); h.unmount();
  assert.equal(signal.aborted, true); pending.resolve(card()); await building;
});
