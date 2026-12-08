# MatchLens Render demo

The Dockerfile builds React and serves it from FastAPI on one Render web service.
HTTP, WebSocket replay updates and the RCB–MI video share the same origin.

## Configuration

- Runtime: Docker; repository root; one instance and one Uvicorn worker.
- Health check: `/api/health`.
- `DEMO_MATCH_ONLY=true` limits playable replays to RCB–MI (`1529297`).
- The historical DuckDB and analyst cache remain available for match analysis.
- `backend/data/media/rcb-mi.mp4` is a compressed copy of the original footage.
  Its timeline is retained for mapped highlights. The Docker image includes no other videos.
- `GEMINI_API_KEY` and `GROQ_API_KEY` are supplied through Render environment
  variables. No deployment-management credentials belong in the application.
- Frontend API/WebSocket URLs use the current origin; no Vite URL overrides are required.
- `CHECKPOINT_DB_PATH=/tmp/matchlens/checkpoints.sqlite`: saved checkpoints reset
  on service restart/redeploy. Replay position is in memory, isolated per browser.
  The browser sends its anonymous ID on API requests and its WebSocket connection.
  Tabs in one browser share a session. Idle disconnected sessions expire after two hours.
  See `browser_session_regression.md` for the preserved feature contract and tests.
- The free compute plan sleeps when idle. Open the link before a scheduled interview;
  an always-on paid plan can be selected separately when needed.

## Verification

Check `/`, `/api/health`, `/api/library`, the featured analyst cache, WebSocket
initial state, and byte-range video requests. In the browser, open the featured
replay, step a ball, save a checkpoint, request a recap, and play a mapped highlight.
