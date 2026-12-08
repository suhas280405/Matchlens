// Transport ordering only: cricket calculations remain in the backend.
export function validReplay(state, matchId) {
  const replay = state?.replay;
  return state?.match_id === matchId && typeof replay?.stream_id === 'string' && replay.stream_id.length > 0
    && ['generation', 'revision', 'position', 'total_deliveries'].every(key => Number.isInteger(replay[key]) && replay[key] >= 0)
    && replay.position <= replay.total_deliveries && typeof replay.is_playing === 'boolean'
    && Number.isFinite(replay.speed) && replay.speed > 0;
}

export function createReplayReceiver(matchId) {
  let current = null;
  const retired = new Set();
  return {
    current: () => current,
    accept(next, allowStreamChange = false) {
      if (!validReplay(next, matchId) || retired.has(next.replay.stream_id)) return false;
      const previous = current?.replay;
      const replay = next.replay;
      if (!previous && !allowStreamChange) return false;
      if (previous?.stream_id === replay.stream_id) {
        if (replay.revision <= previous.revision || replay.generation < previous.generation) return false;
        if (replay.generation === previous.generation && replay.position < previous.position) return false;
      } else if (previous) {
        if (!allowStreamChange) return false;
        retired.add(previous.stream_id);
      }
      current = next;
      return true;
    },
  };
}

// Drop overlapping invocations rather than replaying queued clicks later.
export function createCommandGate() {
  let busy = false;
  return {
    busy: () => busy,
    async run(task) {
      if (busy) return false;
      busy = true;
      try { await task(); return true; }
      finally { busy = false; }
    },
  };
}
