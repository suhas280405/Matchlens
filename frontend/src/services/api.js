// Frontend API service for MatchLens
import { getBrowserSessionId } from './browserSession';
// URLs are configured via environment variables for both local development and production.

const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : {};

// Any loopback host counts as local development: localhost, 127.0.0.1, [::1].
// The port is deliberately not checked, so alternate dev ports work too.
const DEV_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1", "0.0.0.0"]);
const isDev = typeof window !== "undefined" && DEV_HOSTNAMES.has(window.location.hostname);
const DEV_HTTP_BASE = "http://127.0.0.1:8000";
const DEV_WS_BASE = "ws://127.0.0.1:8000/ws/live";

// Explicit VITE_API_BASE / VITE_WS_BASE overrides always win.
const API_BASE = env.VITE_API_BASE || (isDev ? DEV_HTTP_BASE : "");
const WS_BASE =
  env.VITE_WS_BASE ||
  (isDev
    ? DEV_WS_BASE
    : typeof window !== "undefined"
      ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws/live`
      : DEV_WS_BASE);

export function apiTarget() {
  return API_BASE || (typeof window !== "undefined" ? window.location.origin : "same origin");
}

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// Every call goes through here so a dead backend or a proxy that answers with
// index.html surfaces as a real error instead of an indefinite "connecting" state.
async function request(path, options) {
  let res;
  try {
    const headers = new Headers(options?.headers);
    headers.set('X-MatchLens-Session', getBrowserSessionId());
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(
      `Cannot reach the MatchLens API at ${apiTarget()}. Is the backend running?`,
      0
    );
  }

  const contentType = res.headers?.get?.("content-type") || "";
  if (!res.ok) {
    throw new ApiError(`MatchLens API returned HTTP ${res.status} for ${path}.`, res.status);
  }
  if (!contentType.includes("application/json")) {
    throw new ApiError(
      `MatchLens API returned ${contentType || "an unknown content type"} instead of JSON for ${path}. ` +
        `Check VITE_API_BASE or the /api proxy.`,
      res.status
    );
  }
  return res.json();
}

export async function fetchCurrentState(options) {
  return request("/api/matches/current/state", options);
}

export async function fetchCatchUpSummary(mode = "normal") {
  return request(`/api/matches/current/catchup?mode=${mode}`);
}

export async function fetchMatchTwin() {
  return request("/api/matches/current/match-twin");
}

export async function fetchAnalystCache(signal) {
  return request('/api/matches/current/analyst-cache', { signal });
}

export function fetchAIComparisonStatus(signal) {
  return request('/api/ai/comparison-status', { signal });
}

export function compareAIProviders(window, signal) {
  return request('/api/matches/current/ai-comparison', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(window), signal,
  });
}

export async function fetchHeadToHead(batter, bowler, options) {
  if (!batter || !bowler) return null;
  return request(
    `/api/matches/current/head-to-head?batter=${encodeURIComponent(batter)}&bowler=${encodeURIComponent(bowler)}`, options
  );
}

export async function fetchMatchList(limit = 20) {
  return request(`/api/matches?limit=${limit}`);
}

export async function fetchMatchLibrary() {
  return request("/api/library");
}

export async function fetchDeliveries(options) {
  return request("/api/matches/current/deliveries", options);
}

export async function selectMatch(matchId) {
  return request(`/api/simulation/select-match?match_id=${encodeURIComponent(matchId)}`, { method: "POST" });
}

export async function simulationPlay(options) {
  return request("/api/simulation/play", { ...options, method: "POST" });
}

export async function simulationPause(options) {
  return request("/api/simulation/pause", { ...options, method: "POST" });
}

export async function simulationStep({ pauseBeforeStep = false, ...options } = {}) {
  return request(`/api/simulation/step${pauseBeforeStep ? '?pause=true' : ''}`, { ...options, method: "POST" });
}

export async function simulationJump(over, innings = 2, options) {
  return request(`/api/simulation/jump?over=${over}&innings=${innings}`, { ...options, method: "POST" });
}

export async function simulationSetSpeed(multiplier, options) {
  return request(`/api/simulation/speed?multiplier=${multiplier}`, { ...options, method: "POST" });
}

export async function simulationReset(options) {
  return request("/api/simulation/reset", { ...options, method: "POST" });
}

// ---------------------------------------------------------------- catch-up
// Adaptive AI Match Catch-Up: one card, two narrative capabilities, plus
// delivery-level navigation into the ranked turning points.
// Manual, cached generation: without `refresh` the backend reuses the card it
// already built for the same reference window, so repeat requests cost nothing.
export async function fetchCatchUpCard(
  mode = "get_me_up_to_speed",
  checkpointId = null,
  { fromIndex = null, toIndex = null, refresh = false, signal } = {}
) {
  const params = new URLSearchParams({ mode });
  if (checkpointId) params.set("checkpoint_id", checkpointId);
  if (fromIndex != null) params.set("from_index", String(fromIndex));
  if (toIndex != null) params.set("to_index", String(toIndex));
  if (refresh) params.set("refresh", "true");
  return request(`/api/matches/current/catch-up?${params.toString()}`, { signal });
}

export async function fetchCheckpoints(matchId = null, limit = 20, options) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (matchId) params.set("match_id", matchId);
  return request(`/api/checkpoints?${params.toString()}`, options);
}

export async function saveViewingCheckpoint({ label = "", deliveryIndex = null, matchId = null } = {}, options = {}) {
  return request("/api/checkpoints", {
    method: "POST",
    ...options,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label, delivery_index: deliveryIndex, ...(matchId ? { match_id: matchId } : {}) }),
  });
}

export async function seekToDelivery(deliveryIndex) {
  return request(`/api/simulation/seek?delivery_index=${deliveryIndex}`, { method: "POST" });
}

export async function explainMoment(delivery, options = {}) {
  return request("/api/matches/current/moment-explainer", {
    method: "POST",
    ...options,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(delivery),
  });
}

// Live replay socket with bounded exponential-backoff reconnection. The server
// sends INIT_STATE on every (re)connect, so a dropped socket self-heals without
// the caller replaying anything. Returns a handle whose close() stops retrying.
export function createWebSocketConnection(onMessage, onOpen, onClose) {
  let ws = null;
  let closedByClient = false;
  let retryTimer = null;
  let attempt = 0;

  const scheduleRetry = () => {
    if (closedByClient || retryTimer) return;
    const delay = Math.min(8000, 800 * 2 ** Math.min(attempt, 4));
    attempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (closedByClient) return;
    try {
      const url = new URL(WS_BASE);
      url.searchParams.set('session', getBrowserSessionId());
      ws = new WebSocket(url.toString());
    } catch (err) {
      console.error("WS Connection Init Error:", err);
      scheduleRetry();
      return;
    }

    ws.onopen = () => {
      attempt = 0;
      if (onOpen) onOpen();
    };
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (onMessage) onMessage(data);
      } catch (err) {
        console.error("WS Parse Error:", err);
      }
    };
    ws.onclose = () => {
      if (onClose) onClose();
      scheduleRetry();
    };
    ws.onerror = (err) => {
      console.error("WS Error:", err);
      try {
        if (ws) ws.close();
      } catch {
        // The close handler schedules the retry.
      }
    };
  };

  connect();

  return {
    close() {
      closedByClient = true;
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      try {
        if (ws) ws.close();
      } catch {
        // Already closed.
      }
    },
  };
}
