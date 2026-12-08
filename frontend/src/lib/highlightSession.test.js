import test from 'node:test';
import assert from 'node:assert/strict';
import { createHighlightSession } from './highlightSession.js';
class Video extends EventTarget {
  currentTime = 35; paused = true; muted = true; volume = 0.3; playbackRate = 1.5; readyState = 1; currentSrc = 'original.mp4';
  pause() { this.paused = true; }
  play() { this.paused = false; return Promise.resolve(); }
  load() {}
}
test('switching clips preserves the first return snapshot including paused media', async () => {
  const normal = new Video(), clip = new Video();
  const session = createHighlightSession(normal, clip, () => {});
  session.enter({ start: 100, end: 120 });
  session.enter({ start: 200, end: 220 });
  assert.equal(clip.currentTime, 200);
  normal.volume = 1; normal.playbackRate = 2; normal.muted = false;
  await session.leave();
  assert.equal(normal.currentTime, 35); assert.equal(normal.paused, true);
  assert.equal(normal.volume, 0.3); assert.equal(normal.playbackRate, 1.5);
  assert.equal(normal.muted, true); assert.equal(normal.currentSrc, 'original.mp4');
});
test('bounds stop the clip and return resumes initially playing footage', async () => {
  const normal = new Video(), clip = new Video(); normal.paused = false;
  const session = createHighlightSession(normal, clip, () => {});
  session.enter({ start: 100, end: 120 });
  assert.equal(normal.paused, true);
  clip.currentTime = 121; clip.dispatchEvent(new Event('timeupdate'));
  assert.equal(clip.paused, true); assert.equal(clip.currentTime, 120);
  await session.leave(); assert.equal(normal.paused, false); assert.equal(normal.currentTime, 35);
});
test('return before metadata and destruction ignore a late clip load', async () => {
  const normal = new Video(), clip = new Video(); clip.readyState = 0;
  let reports = 0;
  const session = createHighlightSession(normal, clip, () => reports++);
  session.enter({ start: 100, end: 120 });
  await session.leave(); clip.readyState = 1; clip.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(clip.paused, true);
  session.destroy(); const count = reports;
  clip.dispatchEvent(new Event('loadedmetadata')); assert.equal(reports, count);
});
test('blocked return playback gives an explicit resume instruction', async () => {
  const normal = new Video(), clip = new Video(); normal.paused = false;
  let result;
  const session = createHighlightSession(normal, clip, value => { result = value; });
  session.enter({ start: 100, end: 120 }); normal.play = () => Promise.reject(new Error('blocked'));
  await session.leave(); assert.match(result.error, /Select Play footage/);
});

test('an endpoint seeked event does not start another native seek', () => {
  const normal = new Video(), clip = new Video();
  let time = 0, seeks = 0;
  Object.defineProperty(clip, 'currentTime', { get: () => time, set: value => { time = value; seeks++; } });
  const session = createHighlightSession(normal, clip, () => {});
  session.enter({ start: 100, end: 120 });
  clip.currentTime = 121;
  clip.dispatchEvent(new Event('timeupdate'));
  const count = seeks;
  clip.dispatchEvent(new Event('seeked'));
  clip.dispatchEvent(new Event('timeupdate'));
  assert.equal(clip.currentTime, 120);
  assert.equal(clip.paused, true);
  assert.equal(seeks, count);
  session.destroy();
});
