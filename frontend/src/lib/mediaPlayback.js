// Native media adapter only. It has no replay, score, checkpoint or API access.
export function mediaTime(value) {
  if (!Number.isFinite(value) || value < 0) return '–:––';
  const seconds = Math.floor(value);
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}:` : ''}${hours ? String(Math.floor(seconds / 60) % 60).padStart(2, '0') : Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function createMediaPlayback(video, onChange) {
  let active = true;
  let operation = 0;
  let pending = false;
  let loading = video.readyState < 3;
  let message = '';

  const snapshot = () => {
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    return {
      paused: video.paused, ended: video.ended, muted: video.muted || video.volume === 0,
      volume: video.volume, rate: video.playbackRate, currentTime: video.currentTime || 0,
      duration, ready: video.readyState >= 1, failed: Boolean(video.error), pending,
      canSeek: duration > 0 && video.seekable.length > 0 && !video.error,
      loading: loading && !video.error, message,
    };
  };
  const publish = () => { if (active) onChange(snapshot()); };
  const onEvent = event => {
    if (['waiting', 'stalled', 'seeking', 'loadstart', 'emptied'].includes(event.type)) loading = true;
    if (['canplay', 'playing', 'seeked', 'loadeddata'].includes(event.type)) loading = video.readyState < 3;
    if (event.type === 'playing') { message = ''; pending = false; }
    if (['error', 'ended'].includes(event.type)) { loading = false; pending = false; }
    publish();
  };
  const events = ['loadedmetadata', 'durationchange', 'loadeddata', 'canplay', 'play', 'playing',
    'pause', 'ended', 'timeupdate', 'volumechange', 'ratechange', 'progress', 'waiting',
    'stalled', 'seeking', 'seeked', 'loadstart', 'emptied', 'error'];
  events.forEach(event => video.addEventListener(event, onEvent));
  publish();

  const pause = () => {
    operation++;
    pending = false;
    message = '';
    video.pause();
    publish();
  };

  return {
    pause,
    async toggle() {
      if (!active || video.error) return;
      if (pending || !video.paused) { pause(); return; }
      const id = ++operation;
      pending = true;
      message = '';
      publish();
      try {
        await video.play();
      } catch (error) {
        if (active && id === operation) {
          message = error?.name === 'NotAllowedError'
            ? 'Playback was blocked. Select Play footage to try again.'
            : error?.name === 'NotSupportedError'
              ? 'This browser could not play the video. Try reloading the footage.'
              : 'Playback could not start. Select Play footage to try again.';
        }
      } finally {
        if (active && id === operation) { pending = false; publish(); }
      }
    },
    seek(value) {
      if (!active || !snapshot().canSeek || !Number.isFinite(value)) return;
      // Range responses can expose disjoint seekable intervals. Clamp to the
      // nearest interval, rather than reporting a seek that cannot be applied.
      let target = Math.max(0, Math.min(video.duration, value));
      let nearest = video.seekable.start(0);
      for (let i = 0; i < video.seekable.length; i++) {
        const start = video.seekable.start(i), end = video.seekable.end(i);
        if (target >= start && target <= end) { nearest = target; break; }
        for (const edge of [start, end]) if (Math.abs(target - edge) < Math.abs(target - nearest)) nearest = edge;
      }
      target = nearest;
      try { video.currentTime = target; message = ''; }
      catch { message = 'This part of the footage is not available yet. Try again once it loads.'; }
      publish();
    },
    toggleMute() {
      if (!active) return;
      const wasMuted = snapshot().muted;
      // A native volume control may have set volume to zero.
      if (video.volume === 0) video.volume = 1;
      video.muted = !wasMuted;
      publish();
    },
    retry() {
      if (!active) return;
      pause();
      loading = true;
      // Reload only this source, and only on an explicit user action.
      video.load();
      publish();
    },
    destroy() {
      active = false;
      operation++;
      events.forEach(event => video.removeEventListener(event, onEvent));
      video.pause();
    },
  };
}
