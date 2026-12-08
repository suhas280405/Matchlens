import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaPlayback, mediaTime } from './mediaPlayback.js';

class Media extends EventTarget {
  paused = true;
  ended = false;
  muted = false;
  volume = 0.4;
  playbackRate = 1.25;
  currentTime = 24;
  duration = 300;
  readyState = 4;
  error = null;
  ranges = [[0, 300]];
  seekable = { get length() { return this.owner.ranges.length; },
    start: i => this.ranges[i][0], end: i => this.ranges[i][1], owner: this };
  play() { this.paused = false; this.emit('play'); this.emit('playing'); return Promise.resolve(); }
  pause() { this.paused = true; this.emit('pause'); }
  load() { this.currentTime = 0; this.readyState = 0; this.error = null; this.emit('loadstart'); }
  emit(type) { this.dispatchEvent(new Event(type)); }
}
const setup = () => {
  const video = new Media();
  const reports = [];
  const controls = createMediaPlayback(video, value => reports.push(value));
  return { video, reports, controls, latest: () => reports.at(-1) };
};

test('reports native playback, volume and rate without a competing clock', async () => {
  const { video, controls, latest } = setup();
  await controls.toggle();
  assert.equal(latest().paused, false);
  video.currentTime = 40; video.playbackRate = 1.5; video.volume = 0.6;
  video.emit('timeupdate'); video.emit('ratechange'); video.emit('volumechange');
  assert.equal(latest().currentTime, 40);
  assert.equal(latest().rate, 1.5);
  assert.equal(latest().volume, 0.6);
  controls.pause();
  assert.equal(latest().paused, true);
  assert.equal(video.currentTime, 40);
});

test('blocked playback remains paused and provides explicit retry feedback', async () => {
  const { video, controls, latest } = setup();
  video.play = () => Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' }));
  await controls.toggle();
  assert.equal(latest().paused, true);
  assert.equal(latest().pending, false);
  assert.match(latest().message, /blocked/);
  video.play = Media.prototype.play;
  await controls.toggle();
  assert.equal(latest().paused, false);
  assert.equal(latest().message, '');
});

test('cancelled play cannot publish a late failure over a later successful play', async () => {
  const { video, controls, latest } = setup();
  let reject;
  video.play = () => new Promise((resolve, fail) => { reject = fail; });
  const old = controls.toggle();
  assert.equal(latest().pending, true);
  await controls.toggle();
  assert.equal(latest().paused, true);
  video.play = Media.prototype.play;
  await controls.toggle();
  reject(Object.assign(new Error(), { name: 'AbortError' }));
  await old;
  assert.equal(latest().message, '');
  assert.equal(latest().paused, false);
});

test('waiting, failed loading and explicit reload do not change playback rate or volume', () => {
  const { video, controls, latest } = setup();
  video.emit('waiting'); assert.equal(latest().loading, true);
  video.emit('canplay'); assert.equal(latest().loading, false);
  video.error = { code: 2 }; video.emit('error');
  assert.equal(latest().failed, true);
  assert.equal(latest().canSeek, false);
  assert.equal(latest().loading, false);
  controls.retry();
  assert.equal(latest().failed, false);
  assert.equal(latest().loading, true);
  assert.equal(video.paused, true);
  assert.equal(video.volume, 0.4);
  assert.equal(video.playbackRate, 1.25);
});

test('seeks respect metadata, seekable gaps and finite bounds without pausing', async () => {
  const { video, controls, latest } = setup();
  await controls.toggle();
  video.ranges = [[10, 40], [80, 300]];
  controls.seek(60); assert.equal(video.currentTime, 40);
  controls.seek(-10); assert.equal(video.currentTime, 10);
  controls.seek(1000); assert.equal(video.currentTime, 300);
  controls.seek(NaN); assert.equal(video.currentTime, 300);
  assert.equal(video.paused, false);
  video.duration = Infinity; video.emit('durationchange');
  assert.equal(latest().canSeek, false);
  controls.seek(20); assert.equal(video.currentTime, 300);
});

test('mute reflects native volume zero and unmute preserves a nonzero volume', () => {
  const { video, controls, latest } = setup();
  controls.toggleMute(); assert.equal(latest().muted, true);
  controls.toggleMute(); assert.equal(latest().muted, false);
  assert.equal(video.volume, 0.4);
  video.volume = 0; video.emit('volumechange');
  assert.equal(latest().muted, true);
  controls.toggleMute(); assert.equal(latest().muted, false);
  assert.equal(video.volume, 1);
});

test('leaving stops media, detaches listeners and ignores unresolved play results', async () => {
  const { video, controls, reports } = setup();
  let reject;
  video.play = () => new Promise((resolve, fail) => { reject = fail; });
  const old = controls.toggle();
  controls.destroy();
  const count = reports.length;
  reject(new Error('late failure'));
  await old;
  video.emit('timeupdate');
  assert.equal(reports.length, count);
  assert.equal(video.paused, true);
});

test('formats unknown duration and long videos honestly', () => {
  assert.equal(mediaTime(NaN), '–:––');
  assert.equal(mediaTime(Infinity), '–:––');
  assert.equal(mediaTime(0), '0:00');
  assert.equal(mediaTime(69.9), '1:09');
  assert.equal(mediaTime(3661), '1:01:01');
});
