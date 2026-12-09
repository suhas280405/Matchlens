# MatchLens: AI Cricket Context Companion

MatchLens pairs a recorded ball-by-ball cricket replay with AI catch-up and match analysis. The replay supplies scores, events and statistics; Gemini turns those facts into a short briefing. This is a simulated replay, not a live score service.

**Hosted demo:** [matchlens-demo-us.onrender.com](https://matchlens-demo-us.onrender.com/)

The featured match is Mumbai Indians vs Royal Challengers Bengaluru (`1529297`). It opens paused at RCB 149/7 after 18 overs, needing 18 from 12 balls.

## Features

- Match library with search, filters and replay availability. The hosted app supports the featured replay; other matches are static previews.
- Play, pause, next delivery, speed, seeking and reset, with WebSocket score updates.
- AI catch-up for the full match so far or the interval since a saved viewing checkpoint.
- Turning Point Explorer with recorded events, before/after scores and delivery navigation.
- Match Lens assistance and Analyst context: historical precedents, batter/bowler matchups, player context and tactics.
- Optional Gemini/Groq comparison for the same replay window, independent of the normal Gemini provider.
- RCB–MI highlights and mapped key-moment clips. Video playback is independent of the score tracker, not frame-accurate ball-by-ball footage.
- Browser replay sessions: separate browsers have independent state; tabs sharing a browser identity share a session.

## Run locally

Prerequisites: Python 3.12, Node.js 22 and npm. Run the installation commands from the repository root.

### Install dependencies

```powershell
python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
```

Create a `.env` file in the repository root for AI generation:

```dotenv
GEMINI_API_KEY=your_gemini_api_key
# Optional, only for AI Compare:
GROQ_API_KEY=your_groq_api_key
```

Keep `.env` private; it is excluded from Git. Without a Gemini key, the app can still produce recorded-facts recaps.

### Start the backend

Open a PowerShell terminal:

```powershell
cd D:\dream11_fde
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

### Start the frontend

Open a second PowerShell terminal:

```powershell
cd D:\dream11_fde\frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Backend health: [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health). Adjust the paths if cloned elsewhere. Keep both terminals open; press `Ctrl+C` in each to stop. On Windows, `start.bat` also starts both processes after dependencies are installed.

## Local and hosted operation

Both versions can run at the same time. The local frontend connects to `127.0.0.1:8000`; the Render build serves the frontend, API, video and WebSocket from one origin. Local edits reach the hosted app only after they are committed, pushed and deployed.

Each backend has its own replay state and checkpoint storage. If both use the same Gemini key, their AI requests share its quota. `VITE_API_BASE` and `VITE_WS_BASE` override the frontend connection targets when needed.

## Catch-up AI and factual checks

Catch-up generation is manual. Generate a briefing, then click **Update catch-up** to include new play. The briefing stays pinned to its requested window; repeated requests reuse the saved card.

Python calculates the context window, scores, phase totals and candidate events before calling Gemini. Validation checks event IDs, numeric facts, score pairs, chase targets and event-specific player attribution.

The fixes deployed on 9 December 2026:

- Distinguish recorded bowling figures such as B Kumar's `3/10` from team scores.
- Replace an event explanation that fails grounding with that event's recorded facts, then validate the complete recap again. An accurate AI summary can remain visible without retaining the rejected explanation.

Invalid summary facts, unknown events and provider failures can still trigger the recorded-facts fallback. Live hosted verification returned accepted Gemini recaps for MI 28/3 at 3.1 overs and 29/3 at 3.3 overs.

### Server configuration

| Variable | Purpose / repository default |
| --- | --- |
| `GEMINI_API_KEY` | Enables normal Gemini generation |
| `CATCHUP_GEMINI_MODEL` | Catch-up model; default `gemini-3.5-flash-lite` |
| `CATCHUP_GEMINI_FALLBACK_MODEL` | Alternative for an unavailable model; default `gemini-3.5-flash` |
| `CATCHUP_GEMINI_TIMEOUT_SECONDS` | Provider request timeout; default `25` |
| `GROQ_API_KEY` | Optional AI Compare provider key |
| `COMPARISON_GROQ_MODEL` | Comparison model; default `openai/gpt-oss-120b` |
| `DEFAULT_MATCH_ID` | Featured match; default `1529297` |
| `DEMO_MATCH_ONLY` | Restricts playable replays to the featured match |
| `CHECKPOINT_DB_PATH` | SQLite checkpoint location |
| `DUCKDB_PATH` | Historical DuckDB location |
| `HIGHLIGHTS_VIDEO_PATH` | RCB–MI highlights file location |

These are repository defaults, not a guarantee of provider model availability. Existing process environment values take priority over `.env`.

## Architecture and deployment

- **Frontend:** React, Vite and Lucide icons.
- **Backend:** FastAPI, Pydantic, WebSockets and an in-process replay engine.
- **Data:** bundled match JSON, DuckDB historical data and analyst caches; SQLite viewing checkpoints.
- **AI:** Gemini for normal assistance; Groq for the optional comparison experiment.
- **Hosting:** the root `Dockerfile` builds the frontend and serves it through FastAPI on Render. Health check: `/api/health`.

The existing Render service uses branch `codex/render-demo` with manual deploys. Pushing alone does not update the hosted app. The container uses one Uvicorn worker because replay/session state lives in memory. Hosted checkpoints use `/tmp` and reset on restart or redeployment; replay sessions reset too. The free service may need time to wake after inactivity.

## Development checks

Install test tools if needed, then run the backend suite:

```powershell
python -m pip install pytest httpx
python -m pytest backend/tests -q
```

Frontend build and lint:

```powershell
npm --prefix frontend run build
npm --prefix frontend run lint
```

## Video sources

The featured RCB–MI replay uses the configured highlights file and timestamp mappings. See [key-moment highlights](docs/key_moment_highlights.md) for mapping limits and playback behavior.

The older CSK–GT replay (`1370353`) retains its YouTube mapping. Other supported surfaces can use `frontend/public/broadcast/cricket-action.webm`, a clip by Acabashi under CC BY-SA 4.0; attribution is in [broadcast credits](frontend/public/broadcast/CREDITS.md).

## Documentation

- [Architecture and plan](docs/architecture_and_plan.md)
- [RCB–MI featured demo](docs/rcb_mi_2026_demo_migration.md)
- [Catch-up pipeline](docs/adaptive_catch_up_phase0.md)
- [Catch-up window contract](docs/catch_up_window_contract.md)
- [Grounding and event selection](docs/grounding_and_selection_steps_5_6.md)
- [Browser session isolation](docs/browser_session_regression.md)
- [Render deployment](docs/render_deployment.md)
- [Static match previews](docs/static_match_previews.md)
