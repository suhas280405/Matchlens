// Media only: never issues replay/checkpoint commands.
export function createHighlightSession(normal, video, report) {
  let saved = null, selected = null, operation = 0, active = true;
  const publish = patch => { if (active) report({ clip: selected, ...patch }); };
  async function start() {
    if (!selected || video.readyState < 1) return;
    const id = ++operation;
    try {
      video.currentTime = selected.start;
      await video.play();
      if (id === operation) publish({ error: '' });
    } catch { if (id === operation) publish({ error: 'Clip playback could not start. Select Play footage or Return to match.' }); }
  }
  const bound = () => {
    if (!selected) return;
    if (video.currentTime >= selected.end) {
      video.pause();
      // Assigning the endpoint again on every seeked event starts another seek.
      if (video.currentTime > selected.end) video.currentTime = selected.end;
    }
    else if (video.currentTime < selected.start) video.currentTime = selected.start;
  };
  video.addEventListener('loadedmetadata', start);
  video.addEventListener('timeupdate', bound);
  video.addEventListener('seeked', bound);
  return {
    enter(clip) {
      if (!active || !clip || !Number.isFinite(clip.start) || clip.end <= clip.start) return;
      if (!saved) saved = { source: normal.currentSrc, time: normal.currentTime, paused: normal.paused, muted: normal.muted, volume: normal.volume, rate: normal.playbackRate };
      normal.pause(); video.pause(); operation++;
      selected = clip;
      publish({ error: '' });
      if (video.readyState >= 1) start(); else video.load();
    },
    async leave() {
      if (!saved) return;
      operation++; video.pause(); selected = null;
      const snapshot = saved; saved = null;
      const id = operation;
      // The original source stays mounted and is never changed by clip entry.
      normal.pause();
      normal.currentTime = snapshot.time;
      normal.muted = snapshot.muted; normal.volume = snapshot.volume; normal.playbackRate = snapshot.rate;
      publish({ error: '' });
      if (!snapshot.paused) {
        try { await normal.play(); }
        catch { if (id === operation) publish({ error: 'Select Play footage to resume the match video.' }); }
      }
    },
    destroy() {
      active = false; operation++; saved = null; selected = null; video.pause();
      video.removeEventListener('loadedmetadata', start);
      video.removeEventListener('timeupdate', bound);
      video.removeEventListener('seeked', bound);
    },
  };
}
