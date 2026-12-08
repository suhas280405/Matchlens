import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replayedOvers, deliverySymbol } from './replayedOvers.js';

const delivery = (over, ball, extra = '', innings = 1) => ({ match_id: '1529297', innings, over, ball,
  runs_total: extra ? 1 : 0, runs_batter: 0, is_wicket: false, extra_type: extra });
const state = position => ({ match_id: '1529297', current_innings: 2, replay: { position } });

test('all completed overs survive the old twelve-over window without exposing future deliveries', () => {
  const schedule = Array.from({ length: 240 }, (_, i) => delivery(Math.floor(i % 120 / 6), i % 6 + 1, '', i < 120 ? 1 : 2));
  const visible = replayedOvers(schedule, state(238));
  assert.equal(visible.length, 40);
  assert.equal(visible[0].innings, 1);
  assert.equal(visible[19].over_num, 19);
  assert.equal(visible[39].deliveries.length, 4);
  assert.equal(visible.flatMap(over => over.deliveries).length, 238);
  assert.equal(visible.at(-1).deliveries.at(-1).delivery_index, 237);
});

test('extras keep distinct raw identities and do not fill legal-ball slots', () => {
  const schedule = [delivery(0, 1, 'wides'), delivery(0, 2, 'noballs'), delivery(0, 3), delivery(0, 4)];
  const over = replayedOvers(schedule, state(3))[0];
  assert.equal(over.legal, 1); assert.equal(over.runs, 2);
  assert.deepEqual(over.deliveries.map(d => d.delivery_index), [0, 1, 2]);
  assert.deepEqual(over.deliveries.map(deliverySymbol), ['1wd', '1nb', '•']);
});

test('reset removes old overs and a different match recording is never used', () => {
  const schedule = [delivery(0, 1)];
  assert.deepEqual(replayedOvers(schedule, state(0)), []);
  assert.equal(replayedOvers(schedule, { ...state(1), match_id: 'other' }), null);
  assert.equal(replayedOvers(null, state(1)), null);
  assert.equal(deliverySymbol({ ...delivery(0, 1), is_wicket: true, runs_total: 1 }), '1W');
});

test('the three requested boundaries have exact user timestamps and distinct delivery identities', () => {
  const mapping = JSON.parse(readFileSync(new URL('../data/rcbMiHighlights.json', import.meta.url), 'utf8'));
  for (const [index, innings, over, ball, start, batter, bowler] of [
    [23, 1, 3, 5, 159, 'Naman Dhir', 'JR Hazlewood'],
    [29, 1, 4, 5, 167, 'Naman Dhir', 'B Kumar'],
    [31, 1, 5, 1, 176, 'Tilak Varma', 'Rasikh Salam'],
  ]) {
    const clips = mapping.clips.filter(c => c.delivery_index === index);
    assert.equal(clips.length, 1);
    assert.deepEqual([clips[0].innings, clips[0].over, clips[0].ball, clips[0].start, clips[0].batter, clips[0].bowler],
      [innings, over, ball, start, batter, bowler]);
    assert.ok(clips[0].end > start && clips[0].end - start <= 10);
  }
});
