import { useCallback, useEffect, useReducer, useRef } from 'react';
import { createReplayReceiver, createCommandGate, validReplay } from '../lib/replaySession';
import { createWebSocketConnection, fetchCurrentState, simulationPlay, simulationPause,
  simulationStep, simulationJump, simulationSetSpeed, simulationReset } from './api';

const MATCH_ID = '1529297';
const initial = { connection: 'connecting', pending: '', error: '' };

export default function useFeaturedReplay(enabled, onState) {
  const [status, update] = useReducer((previous, patch) => ({ ...previous, ...patch }), initial);
  const sessionRef = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    const session = { receiver: createReplayReceiver(MATCH_ID), gate: createCommandGate(), ready: false, socketConnected: false, active: true, requests: new Set() };
    sessionRef.current = session;
    update(initial);
    const socket = createWebSocketConnection(message => {
      if (!session.active) return;
      const next = message.state || message.data;
      if (!['INIT_STATE', 'BALL_UPDATE', 'STATE_RESET', 'PLAYBACK_UPDATE'].includes(message.type)) return;
      if (!validReplay(next, MATCH_ID)) {
        session.ready = false;
        update({ connection: 'unavailable', error: next?.match_id !== MATCH_ID ? 'The shared replay changed matches. Return to Library to reopen this match.' : 'Replay controls need the updated backend. Restart the backend and refresh the connection.' });
        return;
      }
      const accepted = session.receiver.accept(next, message.type === 'INIT_STATE' || message.type === 'STATE_RESET');
      if (accepted) onState(next);
      const current = session.receiver.current()?.replay;
      if (current?.stream_id !== next.replay.stream_id || current.revision !== next.replay.revision
          || current.generation !== next.replay.generation) return;
      session.ready = true;
      update({ connection: 'connected', error: '' });
    }, () => {
      if (session.active) { session.socketConnected = true; session.ready = false; update({ connection: 'connecting' }); }
    }, () => {
      if (!session.active) return;
      session.ready = false;
      session.socketConnected = false;
      update({ connection: 'reconnecting' });
    });
    return () => {
      session.active = false;
      session.ready = false;
      socket.close();
      session.requests.forEach(controller => controller.abort());
    };
  }, [enabled, onState]);

  const requestWithTimeout = useCallback(async (session, request) => {
    const controller = new AbortController();
    session.requests.add(controller);
    const timer = setTimeout(() => controller.abort(), 12000);
    try { return await request(controller.signal); }
    finally { clearTimeout(timer); session.requests.delete(controller); }
  }, []);

  const refresh = useCallback(async () => {
    const session = sessionRef.current;
    if (!session?.active || session.gate.busy()) return;
    await session.gate.run(async () => {
      update({ pending: 'Refreshing', error: '' });
      try {
        const next = await requestWithTimeout(session, signal => fetchCurrentState({ signal }));
        if (!session.active) return;
        if (!validReplay(next, MATCH_ID)) throw new Error('Replay unavailable or backend needs an update. Return to Library or restart the backend.');
        if (session.receiver.accept(next, true)) onState(next);
        session.ready = session.socketConnected && session.receiver.current()?.replay.stream_id === next.replay.stream_id;
        if (!session.ready) throw new Error('Live replay updates are still reconnecting. Controls will recover when the connection returns.');
        update({ connection: session.ready ? 'connected' : 'unavailable', error: '' });
      } catch (error) {
        if (session.active) { session.ready = false; update({ connection: 'unavailable', error: error.message }); }
      } finally { if (session.active) update({ pending: '' }); }
    });
  }, [onState, requestWithTimeout]);

  const command = useCallback(async (label, request) => {
    const session = sessionRef.current;
    if (!session?.active || !session.ready) return;
    await session.gate.run(async () => {
      update({ pending: label, error: '' });
      try {
        const replay = session.receiver.current().replay;
        const response = await requestWithTimeout(session, signal => request({ signal, headers: {
          'X-MatchLens-Stream': replay.stream_id,
          'X-MatchLens-Generation': String(replay.generation),
        } }));
        if (!session.active) return;
        if (!validReplay(response.state, MATCH_ID)) throw new Error('Replay response was incomplete. Refresh the connection.');
        if (session.receiver.accept(response.state)) onState(response.state);
      } catch (error) {
        if (!session.active) return;
        // A lost HTTP response may still have executed: never automatically repeat a POST.
        session.ready = false;
        update({ connection: 'unavailable', error: `${error.message} Refresh replay state before trying again.` });
      } finally { if (session.active) update({ pending: '' }); }
    });
  }, [onState, requestWithTimeout]);

  return { ...status, refresh,
    play: () => command('Starting', simulationPlay),
    pause: () => command('Pausing', simulationPause),
    step: () => command('Advancing', options => simulationStep({ ...options, pauseBeforeStep: true })),
    jump: (over, innings) => command('Jumping', options => simulationJump(over, innings, options)),
    setSpeed: speed => command('Updating speed', options => simulationSetSpeed(speed, options)),
    reset: () => command('Resetting', simulationReset),
  };
}
