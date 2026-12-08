import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayReceiver, createCommandGate } from './replaySession.js';

const state = (revision, position, overrides = {}) => ({ match_id: '1529297', replay: {
  stream_id: 'first', generation: 1, revision, position, total_deliveries: 254,
  is_playing: false, speed: 1, ...overrides,
} });

test('socket/HTTP duplicate and late responses cannot roll back a ball or controls', () => {
  const receiver = createReplayReceiver('1529297');
  assert.equal(receiver.accept(state(1, 238), true), true);
  assert.equal(receiver.accept(state(3, 239, { is_playing: true, speed: 5 })), true);
  assert.equal(receiver.accept(state(3, 239, { is_playing: true, speed: 5 })), false);
  assert.equal(receiver.accept(state(2, 238)), false);
  assert.equal(receiver.current().replay.position, 239);
  assert.equal(receiver.current().replay.is_playing, true);
  assert.equal(receiver.current().replay.speed, 5);
});

test('backward jump is accepted only in a new generation; pre-reset data stays obsolete', () => {
  const receiver = createReplayReceiver('1529297');
  receiver.accept(state(20, 254), true);
  assert.equal(receiver.accept(state(21, 0)), false);
  assert.equal(receiver.accept(state(22, 0, { generation: 2 })), true);
  assert.equal(receiver.accept(state(21, 254)), false);
  assert.equal(receiver.accept(state(25, 254)), false);
  assert.equal(receiver.current().replay.position, 0);
});

test('server restart/session replacement retires the old stream', () => {
  const receiver = createReplayReceiver('1529297');
  receiver.accept(state(100, 244), true);
  assert.equal(receiver.accept(state(1, 0, { stream_id: 'restart' })), false);
  assert.equal(receiver.accept(state(1, 0, { stream_id: 'restart' }), true), true);
  assert.equal(receiver.accept(state(101, 245), true), false);
  assert.equal(receiver.current().replay.stream_id, 'restart');
});

test('invalid metadata and wrong-match snapshots are rejected', () => {
  const receiver = createReplayReceiver('1529297');
  assert.equal(receiver.accept({ match_id: '1529297' }, true), false);
  assert.equal(receiver.accept({ ...state(1, 0), match_id: '1370353' }, true), false);
  assert.equal(receiver.accept(state(1, 255), true), false);
  assert.equal(receiver.accept(state(1, 0, { speed: null }), true), false);
  assert.equal(receiver.current(), null);
});

test('rapid clicks produce one pending command, then allow the next explicit action', async () => {
  const gate = createCommandGate();
  let release;
  let executions = 0;
  const first = gate.run(async () => { executions += 1; await new Promise(resolve => { release = resolve; }); });
  assert.equal(gate.busy(), true);
  assert.equal(await gate.run(async () => { executions += 1; }), false);
  release();
  assert.equal(await first, true);
  assert.equal(gate.busy(), false);
  await gate.run(async () => { executions += 1; });
  assert.equal(executions, 2);
});

test('failed command unlocks without automatically repeating its mutation', async () => {
  const gate = createCommandGate();
  let executions = 0;
  await assert.rejects(gate.run(async () => { executions += 1; throw new Error('Lost response'); }));
  assert.equal(gate.busy(), false);
  assert.equal(executions, 1);
});
