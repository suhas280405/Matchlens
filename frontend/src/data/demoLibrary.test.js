import test from 'node:test';
import assert from 'node:assert/strict';
import { demoLibrary } from './demoLibrary.js';

const featured = {match_id:'1529297', season:'2026', team1:'Mumbai Indians',team2:'Royal Challengers Bengaluru',replay_available:true};
test('local library and its playable matches remain untouched', () => {
  const source={featured,catalog:[featured,{match_id:'1370353',replay_available:true}]};
  assert.equal(demoLibrary(source,false),source);
  assert.equal(source.catalog[1].replay_available,true);
});
test('deployment adds four static cards and keeps only featured match playable', () => {
  const source={featured,catalog:[featured]};
  const display=demoLibrary(source,true);
  assert.equal(display.catalog.length,5);
  assert.equal(new Set(display.catalog.map(m=>m.match_id)).size,5);
  assert.deepEqual(display.catalog.filter(m=>m.replay_available),[featured]);
  assert.equal(display.catalog.filter(m=>m.static_preview).length,4);
  assert.equal(source.catalog.length,1);
});
