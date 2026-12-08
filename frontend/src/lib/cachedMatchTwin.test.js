import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cachedMatchTwin } from './cachedMatchTwin.js';

const cache = JSON.parse(readFileSync(new URL('../../../backend/data/demo_cache/1529297.json', import.meta.url)));
const dataAt = snapshot => ({ snapshot, provenance: cache.provenance });

test('both history displays agree at the Over 15 shortcut and after 15 completed overs', () => {
  for (const over of [14, 15]) {
    const s = cache.snapshots.find(s => s.innings === 2 && s.overs === over);
    assert.ok(s);
    const result = cachedMatchTwin(dataAt(s));
    assert.equal(result.total_historical_matches, s.match_twins.sample_matches);
    assert.equal(result.win_percentage, s.match_twins.historical_chase_success_pct);
    assert.deepEqual(result.similar_matches.map(t => t.match_id), s.match_twins.examples.map(t => t.match_id));
    assert.ok(result.similar_matches.every(t => t.match_date < '2026-05-10' && t.match_id !== '1529297'));
  }
});

test('all replay positions preserve the curated pool and withhold unavailable rates', () => {
  for (const s of cache.snapshots) {
    const result = cachedMatchTwin(dataAt(s));
    if (!s.match_twins) {
      assert.equal(result.win_percentage, null);
      assert.equal(result.has_enough_samples, false);
      assert.deepEqual(result.similar_matches, []);
      assert.match(result.note, /active chase/);
    } else {
      assert.equal(result.total_historical_matches, s.match_twins.sample_matches);
      assert.equal(result.win_percentage, s.match_twins.historical_chase_success_pct);
      assert.equal(result.has_enough_samples, result.win_percentage != null);
    }
  }
});
