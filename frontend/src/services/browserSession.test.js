import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionIdentity } from './browserSession.js';

const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const storage = () => {
  const data = new Map();
  return { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
};
test('reloads and tabs share identity, different browsers stay separate', () => {
  const a = storage(), b = storage();
  assert.equal(createSessionIdentity(a, () => first), first);
  assert.equal(createSessionIdentity(a, () => second), first);
  assert.equal(createSessionIdentity(b, () => second), second);
});
test('blocked storage still permits an anonymous page identity', () => {
  const blocked = { getItem() { throw Error(); }, setItem() { throw Error(); } };
  assert.equal(createSessionIdentity(blocked, () => first), first);
});
test('invalid stored identities are replaced', () => {
  const a = storage(); a.setItem('matchlens-demo-session', 'broken');
  assert.equal(createSessionIdentity(a, () => first), first);
});
