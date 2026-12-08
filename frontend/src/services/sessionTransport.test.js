import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('HTTP, checkpoint writes and socket reconnects carry the same browser identity', async () => {
  const identity = '11111111-1111-4111-8111-111111111111';
  const calls = [], sockets = [], timers = [];
  const source = readFileSync(new URL('./api.js', import.meta.url), 'utf8')
    .replace(/^import .*;\r?\n/gm, '')
    .replace(/^const env = .*;\r?\n/m, 'const env = {};\n')
    .replace(/export /g, '');
  const context = { Headers, URL, URLSearchParams, console,
    window: { location: new URL('https://example.test') },
    getBrowserSessionId: () => identity,
    setTimeout: fn => { timers.push(fn); return timers.length; }, clearTimeout() {},
    WebSocket: class { constructor(url) { this.url = url; sockets.push(this); } close() {} },
    fetch: async (url, options) => {
      calls.push({url, options});
      return { ok: true, headers: new Headers({'Content-Type':'application/json'}), json: async () => ({}) };
    },
  };
  runInNewContext(source + '\nthis.api = {fetchCurrentState, simulationStep, saveViewingCheckpoint, createWebSocketConnection};', context);
  await context.api.fetchCurrentState();
  await context.api.simulationStep({headers:{'X-MatchLens-Stream':'stream','X-MatchLens-Generation':'2'}});
  await context.api.saveViewingCheckpoint({deliveryIndex:238});
  for (const call of calls) assert.equal(call.options.headers.get('X-MatchLens-Session'),identity);
  assert.equal(calls[1].options.headers.get('X-MatchLens-Stream'),'stream');
  assert.equal(calls[2].options.headers.get('Content-Type'),'application/json');
  const socket = context.api.createWebSocketConnection();
  sockets[0].onclose(); timers[0]();
  assert.equal(sockets.length,2);
  for (const ws of sockets) assert.equal(new URL(ws.url).searchParams.get('session'),identity);
  socket.close();
});
