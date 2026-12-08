import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bowlingOptions, whatIf } from './tacticalOutlook.js';

const cache = JSON.parse(readFileSync(new URL('../../../backend/data/demo_cache/1529297.json', import.meta.url), 'utf8'));
const entry = cache.snapshots[238];

test('entry outlook uses remaining quotas and excludes the last bowler from the next over', () => {
  const options = bowlingOptions(entry, cache.events.slice(0, 238));
  assert.equal(options.active, true);
  assert.equal(options.candidates.find(p => p.name === 'JJ Bumrah').quota_balls_remaining, 6);
  assert.equal(options.candidates.find(p => p.name === 'RA Bawa').quota_balls_remaining, 12);
  assert.ok(!options.candidates.some(p => ['C Bosch', 'DL Chahar'].includes(p.name)));
  assert.ok(options.rotations.length > 0);
  assert.ok(options.rotations.every(([a, b]) => a.name !== 'AM Ghazanfar' && a.name !== b.name));
});

test('rotation options remain legal across all replay states and stop when the innings ends', () => {
  for (const s of cache.snapshots) {
    const options = bowlingOptions(s, cache.events.slice(0, s.delivery_index));
    for (const [a, b] of options.rotations) {
      assert.equal(s.legal_balls % 6, 0);
      assert.ok(s.balls_remaining >= 12);
      assert.notEqual(a.name, b.name);
      assert.notEqual(a.name, options.lastBowler);
      assert.ok(a.quota_balls_remaining >= 6 && b.quota_balls_remaining >= 6);
      assert.ok(s.active_lineups[s.bowling_team].includes(a.name));
      assert.ok(s.active_lineups[s.bowling_team].includes(b.name));
    }
  }
  assert.equal(bowlingOptions(cache.snapshots.at(-1), cache.events).active, false);
});

test('what-if distinguishes continuing chases, targets reached, scores level and all-out endings', () => {
  assert.deepEqual(whatIf(entry, 8, 1), { ballsUsed: 6, ballsLeft: 6, total: 157, wicketsAfter: 8, needed: 10, rate: 10, outcome: 'continues' });
  assert.equal(whatIf(entry, 20).outcome, 'target_reached');
  assert.equal(whatIf(entry, 8, 3).outcome, 'short');
  assert.equal(whatIf({ ...entry, balls_remaining: 3 }, 17).outcome, 'scores_level');
  assert.equal(whatIf({ ...entry, balls_remaining: 3 }, 16).outcome, 'short');
  assert.equal(whatIf({ ...entry, balls_remaining: 3 }, 8).ballsUsed, 3);
});

test('first-innings scenarios calculate totals without claiming a chase outcome', () => {
  const result = whatIf({ ...entry, innings: 1 }, 12, 1);
  assert.equal(result.total, 161);
  assert.equal(result.wicketsAfter, 8);
  assert.equal(result.outcome, 'continues');
  assert.equal(result.needed, undefined);
});
