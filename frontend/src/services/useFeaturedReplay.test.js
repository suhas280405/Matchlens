import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createReplayReceiver, createCommandGate, validReplay } from '../lib/replaySession.js';

const source = readFileSync(new URL('./useFeaturedReplay.js', import.meta.url), 'utf8')
  .replace(/^import[\s\S]*?;\r?\n/gm, '').replace('export default function', 'function');
const snapshot = (revision = 1, position = 238) => ({ match_id: '1529297', replay: {
  stream_id: 'test', generation: 1, revision, position, total_deliveries: 254, is_playing: false, speed: 1,
} });

function harness(services = {}) {
  const slots = [], effects = [], shown = [];
  let cursor = 0, socket;
  const context = { createReplayReceiver, createCommandGate, validReplay, AbortController, setTimeout, clearTimeout,
    useCallback: fn => fn,
    useRef: initial => { const i = cursor++; return slots[i] ??= { current: initial }; },
    useReducer: (reducer, initial) => { const i = cursor++; slots[i] ??= { value: initial }; return [slots[i].value, patch => { slots[i].value = reducer(slots[i].value, patch); }]; },
    useEffect: work => { cursor++; if (!socket) effects.push(work); },
    createWebSocketConnection: (message, open, close) => { socket = { message, open, close }; return { close() {} }; },
    fetchCurrentState: async () => snapshot(2),
    simulationStep: async () => ({ state: snapshot(2, 239) }),
    ...services };
  runInNewContext(`${source}\nthis.controller = useFeaturedReplay;`, context);
  let cleanup;
  return {
    render() { cursor = 0; const result = context.controller(true, value => shown.push(value)); effects.splice(0).forEach(fn => { cleanup = fn(); }); return result; },
    connect(value = snapshot()) { socket.open(); socket.message({ type: 'INIT_STATE', state: value }); },
    disconnect() { socket.close(); },
    unmount() { cleanup?.(); }, shown,
  };
}

test('socket loss blocks commands; reconnection confirms backend cursor, play and speed', async () => {
  let calls = 0;
  const h = harness({ simulationStep: async () => { calls++; return { state: snapshot(4, 244) }; } });
  h.render(); h.connect(); assert.equal(h.render().connection, 'connected');
  h.disconnect(); await h.render().step(); assert.equal(calls, 0); assert.equal(h.render().connection, 'reconnecting');
  const next = snapshot(3, 243); next.replay.is_playing = true; next.replay.speed = 5;
  h.connect(next); assert.equal(h.render().connection, 'connected');
  assert.equal(h.shown.at(-1).replay.speed, 5); assert.equal(h.shown.at(-1).replay.is_playing, true);
  await h.render().step(); assert.equal(calls, 1); assert.equal(h.shown.at(-1).replay.position, 244); h.unmount();
});

test('lost POST response is never retried and requires explicit authoritative refresh', async () => {
  let calls = 0;
  const h = harness({ simulationStep: async () => { calls++; throw new Error('Lost response'); } });
  h.render(); h.connect(); await h.render().step();
  assert.equal(h.render().connection, 'unavailable'); assert.match(h.render().error, /Refresh replay state/);
  await h.render().step(); assert.equal(calls, 1);
  await h.render().refresh(); assert.equal(h.render().connection, 'connected'); assert.equal(calls, 1); h.unmount();
});

test('exit aborts a pending replay command and ignores its late result', async () => {
  let resolve, signal;
  const h = harness({ simulationStep: options => { signal = options.signal; return new Promise(done => { resolve = done; }); } });
  h.render(); h.connect(); const action = h.render().step(); const count = h.shown.length;
  h.unmount(); assert.equal(signal.aborted, true);
  resolve({ state: snapshot(2, 239) }); await action; assert.equal(h.shown.length, count);
});
