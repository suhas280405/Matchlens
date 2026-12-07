# MatchLens — Pre-Interview Technical Audit

**Audit date:** 2026-12-03
**Scope:** full repository at `D:\dream11_fde` (frontend, backend, AI, data, deployment, tests, docs)
**Mode:** read-only audit. No code, dependencies, database or configuration were modified.

### Evidence legend

| Tag | Meaning |
| :-- | :-- |
| **[V]** | **Verified** — I ran the code/command and observed this output in this session. |
| **[C]** | **Code-inferred** — read directly from source; not executed. |
| **[U]** | **Unverified** — could not be established without a browser/production credential. |

Verified runs in this session: `pytest backend/tests/test_engine.py` (4 passed), direct DuckDB queries against `backend/data/ipl.duckdb`, direct invocation of `ReplayMatchFeed` / `MatchTwinEngine` / `GeminiService` / `DuckDBService`, `curl` against the live Vercel deployment, and a temporary Vite dev server on port 5199 (started and stopped by me) to test `/api` proxying.

---

## 0. Executive Summary (read this first)

Six findings decide this interview. Everything else is secondary.

1. **The app is empty if opened at `127.0.0.1:5173`** — the URL in `README.md`, `start.bat`, and `docs/demo_walkthrough.md`. `frontend/src/services/api.js:6` hard-codes `hostname === "localhost"`, so `127.0.0.1` makes `API_BASE = ""` and every API call hits the Vite server, which returns `index.html`. I verified: `GET http://127.0.0.1:5199/api/health` → `200 text/html`. `res.json()` then throws and the UI never leaves "Connecting to the replay feed…". **[V]**
2. **The flagship demo match never ends and shows a losing score.** The default replay (`1370353`) is a **D/L match**: `backend/data/raw/matches/1370353.json` reports `outcome: {winner: CSK, by: {wickets: 5}, method: "D/L"}`. Innings 2 stops after 94 deliveries at 171/5. The tracker computes `target = innings_1_runs + 1 = 215` (`state_tracker.py:80`) and has no D/L handling, so the replay finishes at **171/5, `status: "LIVE"`, `winner: None`**, needing 44 off 26 forever. **[V]**
3. **The AI layer almost certainly is not calling Gemini.** `GEMINI_API_KEY` is absent from the environment and nothing calls `load_dotenv()` (grep over all `*.py`: zero hits; `.env` holds only `VERCEL_TOKEN`). `GeminiService.client` was `None`, and a catch-up completed in 0.011 s returning the exact fallback template. The deployed endpoint returned that same template string in 0.42 s warm. **[V]**
4. **Match Twin hands the current match back to you as its own "closest historical precedent."** For the live demo state I got `1370353` as the #1 twin (`penalty 0.0`, `chase_won: true`). That both spoils the replay outcome and contradicts the "history" framing. **[V]**
5. **`chase_checkpoints` covers only 681 of 1,243 matches, and the `deliveries` table has no ball-by-ball rows at all for IPL 2009–2016.** Seasons 2009, 2009/10, 2011, 2012, 2013, 2014, 2015, 2016 each report `inn1 = 0` matches. Only 685 matches have delivery rows vs 1,243 in `matches`. The repo cannot rebuild this table: `backend/scripts/download_and_ingest.py` refreshes only aggregates and prints "Please run full ingestion" when empty. **[V]**
6. **On Vercel, "Play" does nothing visible and Match Twin answers the wrong question.** Replay state is module-global (`main.py:41-47`), so each serverless instance has its own copy, and `/ws/live` cannot work on Vercel Python functions. The frontend has no polling fallback (grep `setInterval` in `frontend/src`: zero hits). Live prod probes confirmed the divergence: `/api/health` reports `current_ball_index: 0` while the UI has jumped to over 14, and `/api/matches/current/catchup` returned *"Gujarat Titans reach 0/0 in 0.0 ov…"* and Match Twin returned `1352` "situations" for an untouched innings 1. **[V]**

The good news: the deterministic engine is sound and honest, the UI is genuinely well built for a solo project, and the four tests pass. The demo is fixable in three days — see §12.

---

## 1. Actual Architecture

### 1.1 Stack

| Layer | Implementation | Evidence |
| :-- | :-- | :-- |
| Frontend | React 19.3 + Vite 8.3 (SPA, no router), vanilla CSS (2,029 lines), `lucide-react` icons | `frontend/package.json`, `frontend/src/index.css` |
| Backend | Python 3.10.6 local / `python-3.11.0` declared for Vercel, FastAPI, Pydantic v2, uvicorn | `backend/app/main.py`, `backend/runtime.txt` |
| Data | Embedded **DuckDB** file, read-only at query time | `backend/data/ipl.duckdb` (23 MB tracked in repo) |
| AI | `google-generativeai` (legacy SDK), `gemini-1.5-flash` | `backend/app/ai/gemini_service.py:18` |
| Transport | REST for everything + one WebSocket (`/ws/live`) for ball pushes | `backend/app/main.py:202` |
| Deploy | Vercel: static `frontend/dist` + one Python function `api/index.py` | `vercel.json`, live 200s **[V]** |

Notably **absent**: no TypeScript, no state library, no CSS framework, no ORM/migrations, no Docker, no auth, no analytics, no CI, no lockfile at the repo root (only `frontend/package-lock.json`).

### 1.2 Entry points

| Entry | Path | Notes |
| :-- | :-- | :-- |
| Frontend bootstrap | `frontend/src/main.jsx` → `App.jsx` | Single page, `StrictMode` (guarded by `initPromiseRef`) |
| Local backend | `backend/app/main.py` (`app`) | `python -m uvicorn backend.app.main:app --port 8000` |
| Serverless backend | `api/index.py` | Injects repo root into `sys.path`, defaults `DUCKDB_PATH`, re-exports `backend.app.main:app` |
| Dev launcher | `start.bat` | Two `cmd /k` windows, backend 8000 + Vite 5173 |
| Data pipeline | `backend/scripts/download_and_ingest.py` | ⚠ refresh-only; cannot build `matches`/`deliveries` (see §7) |

### 1.3 Module map

```
backend/app/
  main.py            FastAPI routes + module-global singleton services (feed, db, twin, ai)
  config.py          BASE_DIR/DATA_DIR/DB_PATH (DUCKDB_PATH override), GEMINI_API_KEY, DEFAULT_MATCH_ID="1370353"
  engine/
    models.py        Pydantic contracts: DeliveryEvent, MatchState, BatterStats, BowlerStats,
                     OverSummary, RollingWindowStats, MomentumEvent, MatchTwinItem/Result,
                     HeadToHeadStats, CatchUpSummary (unused)
    replay_feed.py   ReplayMatchFeed: JSON→DeliveryEvent list, step/jump/play/pause, WS client set, broadcast loop
    state_tracker.py MatchStateTracker: runs, wickets, CRR/RRR, striker/bowler stats, overs,
                     momentum events, milestones, phase/rolling aggregates, completion
    similarity.py    MatchTwinEngine: DuckDB nearest-neighbour over chase_checkpoints
  data/db.py         DuckDBService: get_head_to_head, get_venue_stats (dead), list_matches
  ai/
    gemini_service.py GeminiService: 2 generators + 2 deterministic fallbacks
    prompts.py       2 system prompts
    schemas.py       CatchUpResponse, MomentExplainerResponse
```

### 1.4 Data flow — dataset to UI

```
Cricsheet JSON  ──(offline, not fully in repo)──▶  ipl.duckdb
  backend/data/raw/matches/*.json (1,245 files)
  backend/data/sample_matches/{1370353,1181768}.json
        │                                              │
        │ at runtime                                   │ only for Match Twin / H2H / match list
        ▼                                              ▼
ReplayMatchFeed._load_match  ──▶ list[DeliveryEvent]   MatchTwinEngine / DuckDBService
        │  (step_next / _playback_loop)
        ▼
MatchStateTracker.process_delivery  ──▶ MatchState (single Pydantic object)
        │
        ├─ REST: GET /api/matches/current/state
        ├─ WS:   BALL_UPDATE {delivery, state}  (only while a server-side playback task runs)
        │
        ▼
frontend App.jsx setMatchState  ──▶
   BroadcastBar (match select), BroadcastStage+ScoreBug (video, score bug, win prob),
   TransportBar (play/pause/step/Ov15/speed/reset), TimelineScrubber (ball chips),
   CompanionPanel → NormalFeed | AnalystFeed, MomentInspector (drawer)
```

**Two independent truth sources.** Replay position lives only in the server process. Everything on screen is a projection of the last `MatchState` the client received; the client keeps `isPlaying`, `speed`, `recentDeliveries` (last 8) locally and never reads replay position back.

### 1.5 Local vs deployed architecture

| | Local | Deployed (Vercel) |
| :-- | :-- | :-- |
| Process model | one long-lived uvicorn process; in-memory state is stable | one Python function; **a new/parallel instance may serve each request** |
| State sharing | `feed` global shared by all callers | per-instance global; not shared **[C]** (corroborated by prod divergence **[V]**) |
| WebSocket | works | `/ws/live` cannot upgrade on Vercel Python; frontend points `wss://<host>/ws/live` **[C]** |
| Background playback | `asyncio.create_task` loops and broadcasts | task survives only in that instance; no client is attached to it **[C]** |
| DB | local file, read-only | file shipped inside the function bundle (`backend/data/ipl.duckdb` is not in `.vercelignore`) **[C]** |
| Cross-origin | `localhost:5173` → `127.0.0.1:8000` (CORS `*`) | same origin, `/api/*` rewrite to `api/index.py` |

---

## 2. Feature Inventory

| Feature | Status | Evidence |
| :-- | :-- | :-- |
| **Normal Mode** | **Implemented** | `frontend/src/components/NormalFeed.jsx` — catch-up card, live insight, scoring pulse (last 5 overs), phase row, current-over ball chips |
| Normal Mode: "More" expander | Implemented | `storyExpanded` state, clamps story > 130 chars |
| Normal Mode: live insight throttle | Implemented, heuristic | `buildInsight()`: last 3 deliveries, first wicket/boundary; suppressed when identical to `catchup.turning_point` |
| **Analyst Mode** | **Implemented (4 accordions)** | `AnalystFeed.jsx`: win-rate summary bar, `Historical match twins`, `Active matchup`, `Player form`, `Leverage pivots` |
| Analyst Mode: analyst-tone AI narrative | **Not implemented** | UI always calls `fetchCatchUpSummary('normal')` (`App.jsx`, `loadCatchup`); `mode` is plumbed to the backend but never varied |
| **Moment Inspector** | **Implemented (drawer)** | `MomentInspector.jsx`; opens from `TimelineScrubber` chips and `NormalFeed` over chips; pauses replay, resumes only if it was playing (`wasPlayingBeforeInspect`) |
| Moment Inspector: accuracy of the inspected ball | **Partial / lossy** | Payload rebuilt from the chip, not from the stored delivery: `dismissal_kind` hard-coded `'caught'`, `runs_extras: 0`, `non_striker` taken from *current* state, `legal_ball_num = over*6 + ball` (wrong with wides/no-balls). Backend then **ignores** the delivery for state and uses `get_feed().get_current_state()` |
| Moment Inspector: speed/type, ball graphic | **Not implemented** | no such fields anywhere in `models.py` or the drawer |
| **Match Twin** | **Implemented, with defects** | `similarity.py`; returns 3 nearest + a win %, but includes the current match and ignores `runs_needed`/`venue` (§4) |
| Score updates | **Implemented** | `ScoreBug.jsx` (score, overs, equation, win bar, last 6), header, timeline; driven by REST response or WS message |
| Replay controls (play/pause/step/speed/reset/jump) | **Implemented locally**, degraded deployed | `TransportBar.jsx` + `/api/simulation/*`; `Play` relies on WS, so on Vercel it is visually dead **[C]** |
| Charts | **Partial** | Only CSS bar columns (``.pulse-bars` in `NormalFeed.jsx`) + a win-probability bar. The claimed **worm curve does not exist**: `innings_1_progression`/`innings_2_progression` are produced by `state_tracker.py:334-335` and consumed by **nothing** in `frontend/src` (grep) |
| Win probability | **Implemented as a hard-coded heuristic, not a model** | `frontend/lib/matchView.js:53-66` (§4) |
| AI narratives (catch-up) | **Partial — fallback path in practice** | `gemini_service.py:22-61`; reachable, but no key configured **[V]** |
| AI narratives (moment) | **Partial — fallback path in practice** | `gemini_service.py:63-95` |
| AI narrative caching | **Not implemented** | no cache/dict/TTL anywhere in `ai/`; docs claim one |
| Dual-persona prompts | **Prompt text only** | `CATCHUP_SYSTEM_PROMPT` mentions both modes; no mode-specific instruction block |
| Live real-world data feed | **Not implemented** | no HTTP client to any cricket API; `FEED_MODE`/`ExternalLiveMatchFeed` from the plan do not exist (grep) |
| Multi-match selection | Implemented for 2 hand-listed + first 8 recent | `BroadcastBar.jsx` `FINAL_MATCH_IDS`, `<select>`; only `1370353` has a mapped YouTube video (`YOUTUBE_MATCH_ID`) |
| Venue averages | **Dead code** | `DuckDBService.get_venue_stats` exists, zero call sites |
| Auth / persistence / accounts | Not implemented (correctly out of scope) | — |

---

## 3. AI Implementation

### 3.1 Model and SDK

```python
# backend/app/ai/gemini_service.py:16-18
import google.generativeai as genai
genai.configure(api_key=self.api_key)
self.client = genai.GenerativeModel("gemini-1.5-flash")
```
**[C]** Model is **`gemini-1.5-flash`**, via the **legacy `google-generativeai` SDK**. `README.md` and both planning docs say "Gemini 2.5 Flash" — that is false for the code as committed. `requirements.txt` and `backend/requirements.txt` pin only `google-generativeai>=0.3.0`.

### 3.2 Prompt construction and grounding inputs

- System prompt is concatenated with a `json.dumps` of a flat dict (`gemini_service.py:24-53`).
- Catch-up grounding: `match`, `venue`, `innings`, `batting_team`, `score`, `target`, `runs_needed`, `balls_remaining`, `crr`, `rrr`, `striker` string, last 3 `milestones`, last 3 `momentum_events`, `mode`. **Not included:** bowler figures, rolling 5/10-over stats, phase splits, Match Twin output, head-to-head. So the plan's "Analytics → PromptBuilder" and "SimEngine → PromptBuilder" edges do not exist.
- Moment grounding: `delivery.model_dump()`, `score_at_moment`, `head_to_head`, `target`, `runs_needed`.
- Guardrail text in `prompts.py`: "ONLY reference players, runs, overs, and events provided" — prompt-only, no post-hoc numeric verification.

### 3.3 Structured output and validation

```python
generation_config={"response_mime_type": "application/json"}
parsed = json.loads(response.text)
return CatchUpResponse(**parsed)
```
**[C]** MIME type only. **No `response_schema`**, so the model is not constrained by the schema; correctness relies on Pydantic construction, which raises on a missing/renamed key and is swallowed by the `except`, silently degrading to the fallback. There is no retry, no temperature/max-token setting, and no validation that names/numbers in the output appear in the input.

### 3.4 Caching, fallback, triggers

| Aspect | Reality |
| :-- | :-- |
| Caching | **None.** No dict/TTL/lru in `backend/app/ai/`. Docs claim "in-memory narrative cache" |
| Fallback | Deterministic f-string synthesizer, `_synthesize_catchup_fallback` / `_synthesize_moment_fallback`; always available, ~11 ms **[V]** |
| Failure handling | Broad `except Exception` + `print(...)`; returns fallback, HTTP 200 always — the UI can never tell AI from template |
| Trigger (catch-up) | `App.jsx` effect keyed on `[viewMode, matchState?.overs_completed, matchState?.match_id]` → **one request per completed over** (~every 2.5 s at 1x). Plus the "Refresh" button |
| Trigger (moment) | Each drawer open, once |
| Blocking | `self.client.generate_content(...)` is **synchronous inside `async def`** → blocks the whole uvicorn event loop for the full Gemini latency **[C]** |

### 3.5 Is the live UI genuinely calling Gemini?

**Almost certainly no.** **[V]** for local, **[V]** for the deployed response text, **[U]** only for whether a key exists in Vercel project settings (cannot see it).

- Local: `GEMINI_API_KEY`/`GOOGLE_API_KEY` unset, `client is None`, 0.011 s, fallback text.
- Deployed: `catchup` warm 0.42 s and returned *verbatim* the fallback sentence `"Gujarat Titans reach 0/0 in 0.0 ov setting the target against Chennai Super Kings"` — a template that only exists in `_synthesize_catchup_fallback`.
- There is no `load_dotenv()` anywhere; `python-dotenv` is installed but unused, so a `.env` file would be ignored even if it had a key.

**Honest framing for the interview:** "Gemini is wired end-to-end with schema validation and a deterministic fallback; in this build no key is configured, so what you see is the fallback narrator. The deterministic path is deliberate, so the demo never depends on network or quota."

---

## 4. Analytics

### 4.1 Exact formulas (as implemented)

| Metric | Formula | Location |
| :-- | :-- | :-- |
| Runs | Σ `runs_total` in current innings (includes wides/no-balls; **also includes penalty runs**) | `state_tracker.py:130` |
| Wickets | count of `is_wicket` in current innings (run-outs counted) | `state_tracker.py:132` |
| Legal balls | increments unless `extra_type ∈ {wides, noballs}` | `state_tracker.py:100-104` |
| Overs display | `(balls // 6) + (balls % 6) / 10` → "14.4" notation | `state_tracker.py:222` |
| **CRR** | `runs * 6 / max(1, legal_balls)` (current innings only) | `state_tracker.py:224` |
| **RRR** | `runs_needed * 6 / max(1, balls_remaining)`, `balls_remaining = max(0, 120 - legal_balls)`; 0.0 if none left | `state_tracker.py:226-230` |
| Batter SR | `runs*100/max(1,balls)`, fours/sixes counted when `runs_batter` is exactly 4/6 | `state_tracker.py:112-116` |
| Bowler econ | `runs*6/max(1,balls)`; byes/leg-byes excluded from bowler runs | `state_tracker.py:119-127` |
| Rolling 5 / 10 | sums over last N **over objects** present, run rate from `len(balls)` of those overs (counts wides/no-balls as balls) | `state_tracker.py:257-268` |
| Phase splits | PP `over_num < 6`, Middle `6 ≤ over_num < 15`, Death `≥ 15` | `state_tracker.py:271-273` |
| **Momentum** | evaluated only when `legal_balls % 6 == 0`; `over.runs ≥ 15` → `batting_surge`; elif `wickets ≥ 2` → `wicket_cluster`; elif `runs == 0` → `pressure_spike` | `state_tracker.py:180-210` |
| **Win probability** | `RRR ≤ 6 → 85`, `≤ 8.5 → 70`, `≤ 11 → 48`, `≤ 14 → 25`, else `10`; then `pct -= wickets*4.5`, clamp `[5,95]` | `frontend/src/lib/matchView.js:53-66` |
| **Match Twin similarity** | `0.35·|Δballs| + 0.35·|Δwickets|·6 + 0.30·|Δrrr|·4`, filters `|Δballs| ≤ 12`, `|Δwickets| ≤ 2`, `LIMIT 3`, ascending | `similarity.py:46-67` |
| Win % (Match Twin) | `100 · COUNT(chase_won) / COUNT(*)` over **checkpoint rows** in the same envelope | `similarity.py:29-41` |
| **Head-to-head** | precomputed at ingest: `COUNT(*)` balls, `SUM(runs_batter)`, dismissals where `is_wicket AND dismissal_kind NOT IN ('run out','retired hurt')`, dot balls where `runs_batter=0 AND runs_extras=0`, SR = `runs*100/balls` | `download_and_ingest.py` (player_matchups) |

### 4.2 Data sources, sample sizes, filtering

- Head-to-head: `player_matchups` (18,599 batter-bowler pairs) **[V]** derived from `deliveries` → **only the 685 matches that have delivery rows** (2008 partial + 2017–2026). "Career IPL head-to-head" in the drawer is therefore *partial career*.
- Match Twin: `chase_checkpoints` = 12,754 rows across **681 matches** **[V]**. A typical query returns ~2,000–2,600 rows; the UI labels these "similar situations" (`AnalystFeed.jsx`), and `total_historical_matches` is literally `COUNT(*)` of checkpoints (`similarity.py:31`).
- Venue: `venue_averages` (38 rows) exists but is never queried by the app.

### 4.3 Assumptions and limitations (be ready for these)

1. **Win % ignores how many runs are needed.** The `WHERE` clause filters only balls and wickets; a probe of the demo scenario returned rows with `runs_needed` from **−5 to 182** in the same envelope **[V]**. Displaying this as "Historical chase win rate" for *this* equation is the weakest analytical claim in the product.
2. **Checkpoint rows, not matches.** Multiple overs from one match are counted, so a match contributes 1–3 rows to a ±12-ball window; the "N similar situations" number is inflated and not a match count.
3. **Current match is in the candidate set** — verified #1 result is `1370353` itself.
4. **`venue` is accepted and discarded** (`find_similar_situations(..., venue=...)` never uses it) — the "venue pace factor" in the plan's vector `S` is absent.
5. **RRR in the twin query is compared, but RRR is balls-based and equals `runs_needed`-driven**, so the penalty double-counts the missing runs only weakly.
6. **Win probability is a step function of RRR and wickets only.** It ignores target size, wickets in hand pattern (it uses wickets *lost* −4.5 each, monotone), current over, and match situation. At the demo state (57 off 36, RRR 9.5, 5 down) it yields **26%**, while Match Twin's historical envelope reports **43.1%** — the two "probabilities" on one screen disagree by 17 points, derived from completely different methods. An interviewer *will* notice.
7. **Rolling/phase aggregates over-count balls** (wides counted in `len(balls)` for run-rate denominators) and **phase buckets assume exactly 6-ball overs** with `over_num` 0-based.
8. **D/L is not modelled**: target is always `inn1 + 1` (`state_tracker.py:80`).
9. **`is_super_over` is always false** in `matches` although innings 3–6 exist (10 matches with a super over) **[V]** — the flag is never populated at ingest.
10. **Momentum thresholds are fixed** (15 runs / 2 wickets / maiden), independent of venue par — the plan promised "vs venue par".

---

## 5. Live Data and Synchronisation

| Question | Answer |
| :-- | :-- |
| Real API or historical replay? | **Historical replay only.** No live cricket API client exists (grep for `requests`/`httpx`/`CricAPI` in `backend/`: none). `FEED_MODE` and `ExternalLiveMatchFeed` from the plan were never built |
| Data actually replayed | `backend/data/raw/matches/<id>.json` if present, else `backend/data/sample_matches/<id>.json`, else **any first JSON file found** (`replay_feed.py:27-67`) — note this silent fallback can load an unrelated match while the API reports the requested `match_id` |
| Transport | REST for all state reads and all controls + WebSocket `BALL_UPDATE`/`STATE_RESET`/`INIT_STATE` |
| Where replay state lives | In-process `ReplayMatchFeed` object: `current_index`, `is_playing`, `speed_multiplier`, `tracker`, `connected_clients` (`replay_feed.py:13-25`). **No DB, no Redis, no file** |
| Does anything persist? | No. Restart, instance recycle, or `select_match` resets position |
| Multiple users | Share one feed on a single process (good for a demo: everyone sees the same ball) **[C]**. Not isolated per session |
| Serverless instances | **Break the model.** Each instance has its own feed at index 0 **[C]**; prod evidence shows index 0 state while UI is at over 14 **[V]** |
| Sync mechanism | Server-side `asyncio` loop pushes every ball (`base_delay_seconds = 2.5`, divided by speed; clamped 0.2–10) to `connected_clients`; client applies `msg.state` wholesale |
| Clock/speed | `play()` creates a task; `pause()` cancels it. `jump_to_over()` calls `reset()` which **does not cancel a running task** `[C]` — a jump during playback leaves the old loop alive until its next sleep elapses, then it resumes from a fresh tracker |
| Client fallback | None. If WS drops, only manual `Next ball`/`Ov 15`/match change update the UI. `onclose` only logs |
| Match switching | `select_match` replaces the module global (`main.py:93-100`). Existing WS clients stay registered on the **old** object (`live_websocket_endpoint` binds `f` at connect), so broadcasts stop reaching them `[C]` |

---

## 6. Deployment

### 6.1 Commands

```bash
# local (as documented)
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
cd frontend && npm run dev -- --host 127.0.0.1 --port 5173
# or: start.bat

# build
npm run build                 # → npm run build --workspace=frontend  → frontend/dist
```
`backend/Procfile` (`uvicorn app.main:app`, cwd `backend/`) and `backend/runtime.txt` (`python-3.11.0`) are **unused by Vercel** — `vercel.json` builds `api/index.py` and serves `frontend/dist`.

### 6.2 Environment variables (names only)

| Name | Read by | Purpose | Present? |
| :-- | :-- | :-- | :-- |
| `GEMINI_API_KEY` | `backend/app/config.py`, `gemini_service.py` | Gemini auth | **No** local env **[V]**; unknown in Vercel |
| `DUCKDB_PATH` | `config.py` | DB path override | No (defaults correctly) |
| `FRONTEND_ORIGIN` | `main.py` | CORS allow-origin | No (falls back to `*` with `allow_credentials=True`, an invalid combo browsers reject for credentialed requests) |
| `VITE_API_BASE` | `frontend/src/services/api.js` | REST base override | No |
| `VITE_WS_BASE` | same | WS URL override | No |
| `VERCEL_TOKEN` | nothing in the app | present in local `.env` (gitignored) | Yes — unrelated to runtime; keep it out of the demo repo and rotate if ever shared |

### 6.3 Endpoints

| Method | Path | Notes |
| :-- | :-- | :-- |
| GET | `/api/health` | match id, playing flag, ball index, delivery count |
| GET | `/api/matches?limit=` | newest matches from DuckDB |
| POST | `/api/simulation/select-match?match_id=` | replaces global feed |
| POST | `/api/simulation/play` \| `/pause` \| `/step` \| `/speed?multiplier=` \| `/reset` | controls; `step`/`jump`/`reset` also broadcast |
| POST | `/api/simulation/jump?over=&innings=` | replays from ball 0 to that over |
| GET | `/api/matches/current/state` | full `MatchState` |
| GET | `/api/matches/current/catchup?mode=` | AI/fallback catch-up |
| GET | `/api/matches/current/match-twin` | twin result |
| GET | `/api/matches/current/head-to-head?batter=&bowler=` | career H2H |
| POST | `/api/matches/current/moment-explainer` | body = `DeliveryEvent` |
| GET | `/api/matches/current/deliveries` | **entire match** delivery list (216 objects) — unused by the UI, large payload |
| WS | `/ws/live` | local only |

### 6.4 Deployment limitations and likely demo failure points

1. **`127.0.0.1:5173` → blank UI** (verified). Use `http://localhost:5173`, or set `VITE_API_BASE=http://127.0.0.1:8000`.
2. Backend not running at audit time (`curl 127.0.0.1:8000/api/health` returned nothing) — `start.bat` has no dependency check, no health wait, and 2 s `timeout` before Vite starts.
3. `Play` produces no visible progress on Vercel (WS unavailable, no polling).
4. Match Twin / catch-up on Vercel describe a **different instant** than the screen (`0/0`, index 0) — verified live.
5. Any Gemini key must be set in Vercel project env; `.env` is never read, and there is no `.env.example`.
6. Vercel Python function bundle includes the 23 MB DuckDB file and `frontend/dist`; cold start measured **6.06 s** on the first probe **[V]**. Demo machines on cold function + 6 s catch-up look broken.
7. `allow_origins=["*"]` + `allow_credentials=True` is invalid for credentialed CORS; harmless today, an easy "why" question.
8. No `LOOP`/WS adapter (e.g. `asgi.py` for Render/WebSocket-capable host); `backend/Procfile` targets Render but the WS URL the frontend builds is derived from `window.location`, which works there.
9. Root `requirements.txt` and `backend/requirements.txt` differ slightly (`uvicorn` vs `uvicorn[standard]`) — the extras matter for WebSocket support.
10. `vercel.json` rewrites `/((?!api/).*)` → `/index.html`, which masks the missing-proxy failure as a 200 HTML response, making the blank UI hard to diagnose under time pressure.

---

## 7. Data Correctness

### 7.1 Measured counts (`backend/data/ipl.duckdb`) **[V]**

| Table | Rows | Claimed in README / plan | Verdict |
| :-- | --: | :-- | :-- |
| `matches` | **1,243** | 1,243 | ✅ |
| `deliveries` | **163,532** | 163,532 | ✅ count, ❌ coverage |
| `player_matchups` | **18,599** | 18,599 | ✅ |
| `venue_averages` | **38** | 38 | ✅ |
| `chase_checkpoints` | **12,754** (681 distinct matches) | 12,754 | ✅ count, ⚠ only 55% of matches |

Date range: **2008-04-18 → 2026-05-31**, 19 season labels (`2007/08, 2009, 2009/10, 2011 … 2026`). README says "2008–2024" — **out of date**; the DB includes 2025 and 2026 (74 matches each).

### 7.2 The deliveries gap (most important data finding) **[V]**

```
season      matches  inn1  inn2
2007/08        58     19    19
2009           57      0     0
2009/10        60      0     0
2011           73      0     0
2012           74      0     0
2013           76      0     0
2014           60      0     0
2015           59      0     0
2016           60      0     0
2017           59     59    59
... 2018–2026  all have inn1 = inn2 = matches
```
**519 matches from 2009–2016 have metadata but zero ball-by-ball rows**, plus 39 of 58 from 2008 → only **685 of 1,243 matches** can be replayed or contribute to head-to-head, and **681** to Match Twin. Consequence: the headline "1,243 matches / 163,532 deliveries" is true as two independent facts but false as "ball-by-ball for 1,243 matches".

### 7.3 Known mismatches and misleading labels

| Item | Reality |
| :-- | :-- |
| `1,245` raw JSON files vs `1,243` matches | two files are not represented as `matches` rows (season labels also appear as both `2012`/`'2012'`, `2013`, `2015`, `2016`, `2017` variants in `info.season`) |
| `is_super_over` | always false; 10 matches contain innings 3–4 (super overs), 1 match has innings 5–6 |
| Target derivation | `inn1_runs + 1`, no D/L, no super-over, ignores `outcome.method` entirely |
| Demo match status | ends `LIVE`, 171/5 chasing 215, real outcome "CSK won by 5 wickets (D/L)" — the UI shows an unwinnable equation and no winner **[V]** |
| "12,754 situational chase checkpoints" | 12,754 rows, 681 matches — a *checkpoint* is one per over, so the label "situational snapshots" is optimistic (they are over-end snapshots with only 4 features) |
| "N similar situations" in UI | checkpoint rows, not matches (§4.3) |
| `runs_needed` range in a single envelope | −5 … 182, so "win rate in this situation" is an average over wildly different equations **[V]** |
| Head-to-head "career" | computed over 685 matches only |
| Replay silently substitutes a different match | `_load_match` falls back to `available[0]` when the id is unknown, while `self.match_id` is reassigned to the file stem — the UI's selected match and the replayed match can diverge |

### 7.4 Data leakage

- **Not leakage:** the twin engine querying `chase_checkpoints` that contain `winner`/`chase_won`. Precedent lookup is legitimately retrospective *as long as it is framed as "what happened in similar spots".*
- **Leakage/spoiler:** the queried match appears in its own precedent list (verified #1). On screen this reads as "the closest historical precedent already won this chase".
- **Framing risk:** the win % is presented next to a live win probability as though the two were comparable. They are not (§4.3.6).

### 7.5 Scenario accuracy

At `jump_to_over(14, 2)` the replay reports **CSK 158/5 in 14.0 overs, target 215, need 57 off 36, RRR 9.50, CRR 11.29, striker RA Jadeja 4(3), bowler Mohammed Shami 3-0-29-0**, phases PP 72/0, Middle 86/5, Death 0/0 **[V]**. Internally consistent and faithful to the Cricsheet file, but note the actual 15-over D/L revised target of 171 makes the displayed equation (215) wrong relative to the real match; the final state is therefore unreachable and `winner` stays `None`.

---

## 8. UI/UX Review (from code — browser not driven)

**Strengths (worth saying out loud in the interview):** a genuine broadcast-first layout (`grid-template-columns: minmax(0,1fr) 404px`, collapsed 44 px), a real transport bar, explicit `focus-visible` outlines (`index.css:71-75`, `:300`), `prefers-reduced-motion` block (`:2021`), `role="tablist"`/`aria-selected` on the mode switch, `aria-label`s on ball chips, `aria-expanded` on accordions, keyboard `C` shortcut with input-tag guarding, resume-on-visibility-change, and a documented licensed fallback clip.

| # | Issue | Evidence | Severity |
| :-- | :-- | :-- | :-- |
| 1 | **Blank UI at `127.0.0.1`** (§0.1) | `api.js:6-8`; verified 200 text/html | **Blocker** |
| 2 | Loading/empty states are indistinguishable from failure; errors only `console.error`, no visible error surface | `App.jsx` init `.catch`, `NormalFeed` "Connecting…" | High |
| 3 | Two different "probabilities" on one screen (26% score bug vs 43.1% twin summary) | `matchView.js:53`, `similarity.py:29` | High (credibility) |
| 4 | Score bug shows win bar **only** on a chase; innings 1 has no probability at all | `ScoreBug.jsx` (`{chase && batPct != null && …}`) | Medium |
| 5 | Match Twin rows show "CHASE WON / DEFENDED" for the *current* match → spoiler | verified | High (demo) |
| 6 | Drawer is a `<div class="moment-backdrop">` + `<aside>`; no `role="dialog"`, no `aria-modal`, no focus trap or autofocus — keyboard users stay behind the scrim | `MomentInspector.jsx` | Medium (a11y) |
| 7 | Drawer's over label (`Over {over+1}.{ball}`) disagrees with the backend fallback string (`Over {over}.{ball}`) | `MomentInspector.jsx` vs `gemini_service.py:133` | Low (visible inconsistency) |
| 8 | Timeline auto-scrolls to the far right on every over change and fights a user who scrolled back | `TimelineScrubber.jsx` (`el.scrollLeft = el.scrollWidth`) | Medium |
| 9 | Clicking anywhere on the video toggles play; combined with the drawer/scrim this can cause surprise pauses | `BroadcastStage.jsx` (`onClick={onTogglePlay}`) | Medium |
| 10 | Fixed 404 px companion + 16:9 stage: below 960 px the layout stacks, so the "never resizes the broadcast" promise breaks on a phone; at 390 px the transport row of 6+ controls has no documented overflow handling | `index.css:107-117, 1829-2029` | Medium (needs browser check) |
| 11 | `recent_overs` is capped at 12 by the backend, so the "last five overs" chart and timeline silently lose history after over 12 — after `jump_to_over(14)` the strip starts at over 3 | `state_tracker.py` (`recent_overs[-12:]`) | Medium |
| 12 | Match dropdown mixes two hard-coded finals with the 8 most recent matches; "Ov 15" resets to innings 2 of whatever is loaded, and for `1181768` it is past the innings end | `BroadcastBar.jsx`, `TransportBar.jsx` | Medium |
| 13 | Insight card duplicates the catch-up's turning point unless strings differ exactly (`title !== turning_point`) — brittle | `NormalFeed.jsx` (`showInsight`) | Low |
| 14 | Video and replay are only loosely coupled (fraction seek on start/jump, 2× cap vs 5× replay) — the UI does label this honestly | `App.jsx`, `TransportBar.jsx` | Low (disclosed) |
| 15 | `fonts`/contrast unverified | — | **[U]** |

**Requires browser verification:** actual contrast ratios, mobile stacking at 390 px, drawer focus behaviour, YouTube embed load/error path, and whether the `127.0.0.1` failure is as total as inferred (start at `localhost:5173` to see the intended UI).

---

## 9. Tests

### 9.1 Existing tests — `backend/tests/test_engine.py` (4 tests, one file, ~90 lines)

| Test | Covers | Quality |
| :-- | :-- | :-- |
| `test_state_tracker_basic` | toss→batting-team derivation, 6 balls, runs=15, overs=1.0, CRR=15.0, one `batting_surge` momentum event | Real assertions; also encodes the fixed 15-run threshold |
| `test_similarity_match_twin` | engine returns >0 situations, ≤limit items, win% in [0,100], first item has target/balls | Weak: no assertion on *correct* neighbours, no determinism check, no self-match exclusion |
| `test_duckdb_head_to_head` | `V Kohli` vs `JJ Bumrah` returns balls>0, runs>0 | Smoke test only |
| `test_replay_feed_stepping` | default feed loads >0 deliveries, `step_next` advances index | Smoke test |

### 9.2 Executed result **[V]**

```
python -m pytest backend/tests/test_engine.py -v
... 4 passed in 6.73s   (Python 3.10.6, pytest 9.0.2)
```
Report exactly this. Do not claim more.

### 9.3 Untested (i.e. everything else)

- All 13 FastAPI routes and the WebSocket — no `TestClient`, no `httpx`.
- `select_match`, `jump_to_over` during playback, `reset` during playback, `speed` clamping.
- Innings transition, D/L matches, super overs, all-out, tie, chase-completed mid-over.
- Gemini path: no test with a mocked client; no test that the fallback text is grounded.
- Validation failure behaviour (`CatchUpResponse(**parsed)` with a bad key).
- Frontend: **zero tests**, no linter run in this audit (`oxlint` is configured in `frontend/.oxlintrc.json` but not run here), no build run in this audit.
- Match Twin self-inclusion, checkpoint-vs-match counting, `venue` being ignored.
- `total_historical_matches` semantics.

---

## 10. Plan vs Reality

Sources compared: `docs/architecture_and_plan.md`, `docs/demo_walkthrough.md` (+ `matchlens_technical_plan.md`, same text as the former).

| # | Claim | Reality | Verdict |
| :-- | :-- | :-- | :-- |
| 1 | "1,243 matches, 163,532 deliveries, 2008–2024" | counts true; **deliveries exist for only 685 matches**; data runs to **2026** | ⚠ Misleading |
| 2 | "12,754 chase checkpoints" | true as rows, **681 distinct matches** | ⚠ Misleading |
| 3 | "18,599 head-to-head pairs" | true (over 685 matches) | ✅ |
| 4 | "Gemini 2.5 Flash, structured JSON outputs" | **`gemini-1.5-flash`**, legacy SDK, MIME-type only, no `response_schema` | ❌ |
| 5 | "In-memory narrative cache" | **no cache at all** | ❌ |
| 6 | "100% resilience with fallback synthesizer" | true — fallback is the observed path | ✅ |
| 7 | "DuckDB queries 250k deliveries in <15 ms" | dataset is 163k; not benchmarked in this audit | **Unverified** |
| 8 | "WebSocket `/ws/live` live ball updates" | works locally; **impossible on the deployed Vercel target** | ⚠ Local-only |
| 9 | "`FEED_MODE=replay|live`, `ExternalLiveMatchFeed`" | **does not exist** | ❌ |
| 10 | "Match Twin vector search, venue pace factor" | penalty score, **`venue` ignored** | ⚠ Partial |
| 11 | "In the N historical instances matching this exact situation, chasers won X%" | N = checkpoint rows; **`runs_needed` not filtered**; current match included | ❌ |
| 12 | "Top 3 closest historical matches with what happened" | ✅ (plus the current match, and no venue/date narrative) | ⚠ |
| 13 | "Phase benchmark vs venue par" | phase runs/ wickets shown; **no venue par anywhere**; `get_venue_stats` dead | ❌ |
| 14 | "Comparative score worm curve (gold dashed vs cyan)" | **not implemented**; progression arrays exist but are unused | ❌ |
| 15 | "5-over progression bar chart" | ✅ CSS bars | ✅ |
| 16 | "Moment Inspector: ball graphic, speed/type, H2H, AI" | drawer + H2H + (fallback) AI; **no ball graphic or speed/type**; payload lossy | ⚠ Partial |
| 17 | "Dual persona: Normal vs Analyst tone" | prompt mentions it; UI never requests analyst mode | ⚠ Prompt-only |
| 18 | "3 instant evaluation demo scenarios" | a match dropdown with 2 finals; no scenario presets | ⚠ Partial |
| 19 | "Demo opens paused at over 14 of the chase" | ✅ `simulationJump(14,2)` on untouched first innings — but it is **not paused** server-side (`jump` leaves `is_playing` false, so UI shows paused) ✅ | ✅ |
| 20 | "Verified backend + frontend integration (12/12 steps)" | the documented `127.0.0.1:5173` origin fails (§0.1) | ❌ |
| 21 | "Deployed & verified live" on Vercel | `/api/health`, `/state`, `/catchup` return 200 **[V]**, but cross-instance state divergence makes the deployed app incoherent | ⚠ Deployed, not coherent |
| 22 | "4/4 unit tests passed" | ✅ reproduced (4 passed) | ✅ |
| 23 | "Alpha: no Redis/Kafka, everything local" | ✅ true | ✅ |

---

## 11. Top 10 Likely Interviewer Challenges (with grounded answers)

1. **"Your app is blank. Why?"**
   `api.js:6` gates the backend URL on `hostname === "localhost"`; Vite has no `/api` proxy (`vite.config.js`), so `127.0.0.1:5173` fetches HTML and `res.json()` throws. *Honest answer:* "Yes — a one-line origin heuristic. The fix is a Vite proxy or `VITE_API_BASE`; I verified it returns `index.html`."

2. **"Where does win probability come from?"**
   It is a 5-branch step function of RRR with −4.5 per wicket, clamped 5–95 (`matchView.js:53-66`) — no model, no calibration, no innings-1 case. *Answer:* "Deliberately a labelled heuristic; the honest version is a logistic fit over `chase_checkpoints`, which I have the data for but didn't ship."

3. **"Show me the AI."**
   Model is `gemini-1.5-flash` via the deprecated `google-generativeai` SDK; no key is configured, no `.env` loading, and the text on screen is `_synthesize_catchup_fallback`. *Answer:* "The grounding path and schema exist and degrade deterministically; what you're seeing is the fallback, and I can show you the prompt and payload."

4. **"Why should I trust the 'historical win rate'?"**
   Because it is not conditioned on runs needed: one envelope spans −5 to 182 required runs, counts checkpoint rows rather than matches, and includes the live match itself. *Answer:* acknowledge, then describe the correct query (per-match latest checkpoint, filter `runs_needed` band, `EXCLUDE match_id`).

5. **"How does state work across requests on serverless?"**
   It doesn't. `feed` is a module global (`main.py:41-47`); each lambda has its own. Verified: prod `/api/health` index 0 while the UI is at over 14, and `/catchup` described `0/0`.

6. **"Is this live cricket?"**
   No. It's a deterministic replay of Cricsheet JSON with no external API client. The UI does label it "Simulated live" (`BroadcastStage.jsx`) — say so immediately.

7. **"Your `Ov 15` button ends the match at 171/5 — did CSK lose?"**
   No. `1370353` is a D/L match; the tracker sets `target = inn1 + 1 = 215` and never marks completion, so the replay finishes "LIVE". This is a real bug, not a data quirk.

8. **"Why does the AI call run per over?"**
   `App.jsx` effect depends on `overs_completed`, so one Gemini request per over (~every 2.5 s at 1x), with no cache — and the call is synchronous inside `async def`, so it blocks the event loop.

9. **"Turn off the network — what breaks?"**
   Local: only the YouTube embed (falls back to the CC clip) — the replay, twin, H2H and fallback narrative all survive. Deployed: the app still renders, but `Play` produces nothing (no WS, no polling) and two trading card-style numbers describe different instants.

10. **"What would you do differently with more time?"**
    Name the top three honestly: (a) persist replay position in a shared store so state is request-independent, (b) replace the win-probability heuristic with a fitted model whose inputs are exactly the twin's features, (c) make the AI layer a proper async client with schema-constrained output, caching and a visible "fallback" badge.

Also expect: *"Why DuckDB?"* (in-process OLAP, zero infra, reads JSON directly — defensible); *"Why a global singleton?"* (fastest path to a demo, wrong for multi-tenant); *"Show me a test for the API"* (there is none — say so).

---

## 12. Three-Day Priorities

Effort estimates assume you are the only developer and you re-verify after each change.

### P0 — Demo blockers (do first, ~4–6 h total)

| # | Change | Effort | Risk | Why |
| :-- | :-- | :-- | :-- | :-- |
| 1 | Make the frontend work at any loopback host: add a Vite `server.proxy` for `/api` + `/ws`, **or** treat `127.0.0.1` as dev in `api.js:6`, **or** simply demo at `http://localhost:5173`. Lowest-risk: demo at `localhost` and change `README.md`/`start.bat`/walkthrough to say so | 10 m (doc) / 20 m (proxy) | Very low | Verified blank-screen failure on the documented URL |
| 2 | Fix the demo match end-state: treat `outcome.method == "D/L"` by using the innings-2 result (or at minimum mark `status: COMPLETED` and set `winner` from `match_info["outcome"]` when deliveries run out) | 1–2 h | Medium (touches the tracker) | Otherwise the demo finishes on "171/5, need 44 off 26, LIVE" |
| 3 | Exclude the current match from Match Twin: add `AND match_id <> ?` to both queries in `similarity.py:29-67` | 15 m | Low | Verified the app currently spoils its own replay |
| 4 | Rehearse on the **local** stack end-to-end: backend + `localhost:5173`, 20 minutes of clicking, then decide whether Vercel is mentioned at all | 45 m | None | Catches every other unknown |
| 5 | Ensure the demo machine has dependencies installed and the backend is actually up before the call (`start.bat` + a `/api/health` check) | 20 m | Low | Port 8000 was dead at audit time |

### P1 — High-impact polish (~3–4 h)

| # | Change | Effort | Risk | Why |
| :-- | :-- | :-- | :-- | :-- |
| 6 | Rename the twin labels to what they measure: "N similar over-end situations" and add a one-line caveat ("not conditioned on runs needed") — copy only, no logic | 20 m | Very low | Pre-empts the strongest analytical challenge |
| 7 | Make the win-probability heuristic at least use runs needed: e.g. multiply RRR tiers by a wicket-factor and clamp; or better, label it "Pressure index" | 30–60 m | Low | Removes the 26% vs 43% contradiction or reframes it honestly |
| 8 | Show a visible "AI: grounded fallback" vs "AI: Gemini" badge from a `source` field on the response | 45 m | Low | Turns the biggest AI weakness into a credibility win |
| 9 | Never send Gemini a request per over: gate on over boundaries ≥ 3 overs apart, or only on user action | 30 m | Low | Protects quota/latency if a key is added |
| 10 | Drawer a11y: `role="dialog"`, `aria-modal="true"`, autofocus on close button, restore focus, keep Escape | 30 m | Low | Cheap, visible craft |
| 11 | Cap/annotate the timeline honestly: label "last 12 overs" instead of implying full-match history | 15 m | Very low | The strip already truncates |
| 12 | Fix the Moment Inspector payload: pass the stored delivery (including `dismissal_kind`, `non_striker`) rather than reconstructing it, and drop the `legal_ball_num = over*6+ball` maths | 45 m | Low-medium | Removes a wrong "caught" on every wicket explained |

### P2 — Optional (~3–5 h, only if P0/P1 are done and rehearsed)

| # | Change | Effort | Risk |
| :-- | :-- | :-- | :-- |
| 13 | Build the promised score worm from the already-available `innings_1_progression` / `innings_2_progression` (the data is there; it is purely a new presentational component) | 2–3 h | Medium |
| 14 | Add 3 API tests with `TestClient` (health, state, match-twin self-exclusion) | 1 h | Low |
| 15 | Replace the deprecated SDK with `google-genai` + `response_schema` for true structured output | 2 h | Medium (new dep — the brief says minimal changes) |
| 16 | Persist replay position (`index`, `is_playing`, `speed`) in a tiny file/table so Vercel instances agree, or drop Vercel to a single-instance host | 2–4 h | High |
| 17 | Rebuild the `deliveries` table for 2009–2016 so "1,243 matches" becomes truthful | 3 h+ | High (ingest code is missing; do **not** start this in three days) |

**Do not start:** rebuilding the dataset, multi-user sessions, auth, or a real live-data adapter. None of them can be finished and verified safely before the interview, and each risks breaking the one path that currently works.

---

## Appendix A — One-page demo runbook (from verified behaviour)

1. `python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000`
2. `cd frontend && npm run dev -- --host 127.0.0.1 --port 5173`
3. Open **`http://localhost:5173`** (not `127.0.0.1`).
4. Confirm the score bug reads **CSK 158/5 (14.0 ov), need 57 off 36, RRR 9.50** — that is the verified state after the automatic jump.
5. Normal mode: catch-up card (fallback narrative — say so), Refresh, scoring pulse, phase row, current over chips.
6. Click a ball chip → drawer (pauses; close resumes if it was playing). Note it shows a partial career H2H.
7. Analyst mode: twin summary (43.1% at this state, and the #1 twin is this match until P0-3 is fixed), matchup, form, pivots.
8. Do **not** use `Play` on the deployed URL. For live motion use `Next ball` (works over REST everywhere) or `Play` locally where the WebSocket is real.
9. Stop before over 15.4, where the replay runs out of deliveries and can never declare a winner unless P0-2 is done.

## Appendix B — Method and limitations

- Everything under **[V]** was executed in this session against the repository on the audit machine or against the public deployment with read-only `GET`s. No production `POST` was issued and no state was mutated.
- No browser was driven, no screenshot was taken, no dependency was installed, and no file other than this report was created.
- Not established: whether a Gemini key exists in Vercel project settings; whether `oxlint` or a production build pass today (not run, per audit scope); contrast ratios, mobile rendering, YouTube embed behaviour, and drawer focus behaviour (require a browser).
