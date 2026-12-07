# Adaptive AI Match Catch-Up — Phase 0 Foundation

Phase 0 builds the technical foundation for one unified feature with three
capabilities, and validates it end to end on a single match
(`1370353`, the 2023 IPL final: GT 214/4 vs CSK, rain-revised 171 in 15 overs).

- **Get me up to speed** — summarise the match so far for a late joiner, explain
  its progression and name the key moments.
- **Since you last checked** — summarise only the window between the saved
  viewing checkpoint and the current replay position.
- **Turning Point Explorer** — rank significant moments, explain their impact
  with before/after statistics and navigate the replay to that delivery.

## Pipeline

```
Match data (ReplayMatchFeed + MatchStateTracker)
  -> Context window selection        backend/app/catchup/context.py
  -> Event extraction and ranking    backend/app/catchup/events.py
  -> Gemini narrative               backend/app/catchup/ai.py
  -> Response validation            backend/app/catchup/ai.py::validate_narrative
  -> Interactive catch-up card      backend/app/catchup/service.py + frontend CatchUpCard
```

Python owns every fact. The model selects and explains among candidates it is
given; it never computes a statistic.

## What was reused (not rebuilt)

| Need | Existing component | How it is reused |
| --- | --- | --- |
| Match data | `ReplayMatchFeed` (`backend/app/engine/replay_feed.py`) | Single source of truth; deliveries are indexed 0..n and the replay position *is* the checkpoint position |
| Deterministic stats | `MatchStateTracker` (`state_tracker.py`) | Replayed into a throwaway tracker at any index to produce verified before/after snapshots (score, overs, CRR, RRR, rolling windows) |
| Match metadata | `ReplayMatchFeed.match_info` | Teams, venue, toss, revised target, innings meta, recorded outcome |
| Similarity context | `MatchTwinEngine` | Not yet used by the catch-up card; unchanged and available for Phase 2 |
| AI plumbing | `GeminiService` patterns (`ai/gemini_service.py`) | Same SDK/config approach, but the catch-up layer adds schema validation and a fact-only fallback |
| Delivery navigation | `/api/simulation/jump` | Extended with `jump_to_delivery(index)` for exact delivery-level seeks |
| UI shell | Companion rail, `NormalFeed`, ball chips, design tokens | The new card is a section in the existing rail and reuses the CSS token system |

## Data model

`backend/app/catchup/models.py`

- `WindowInfo` — `mode`, `from_index`, `to_index`, boundary labels, deliveries
  and overs covered, `is_empty`.
- `MatchEvent` — `event_id`, `kind`, innings/over/ball, `delivery_index`,
  `score_before`/`score_after` snapshots, players, `impact`, `impact_label`,
  and a factual `narrative_hint`.
- `MatchContext` — the single object every capability shares: match meta,
  window, before/now snapshots, ranked events, phase and innings summaries,
  recent overs, notes.
- `CatchUpNarrative` — the only shape the model may return: `headline`,
  `summary`, `progression[]`, `key_moments[{event_id, why_it_mattered}]`,
  `tactical_note`.
- `CatchUpCard` — narrative + validation + turning points + window + latency.
- `ViewingCheckpoint` — manually saved position (SQLite).

### Event kinds and impact

Candidates: `innings_break`, `wicket`, `six`, `four`, `over_surge` (15+ runs),
`wicket_cluster` (2+ wickets in an over), `maiden_over`, `milestone` (50/100),
`pressure_swing` (required rate +3 in an over), `match_end`.

`impact = base(kind) + min(30, 0.9 * |Δpressure|) + over/run bonus`, capped at
100. Pressure is the same uncalibrated 0-100 heuristic the UI already uses
(`0.6 * demand + 0.25 * wickets + 0.15 * lateness` for a chase), **not** a win
probability. Ranking is impact desc, then most recent first.

## Guardrails

`validate_narrative()` rejects an AI response when:

1. it references an `event_id` that was not supplied (or repeats one),
2. it contains any number that does not exist in the context — compared with a
   1% tolerance, single digits exempted as ordinary counts,
3. required fields are empty or a key moment is missing when events exist.

On rejection (or timeout/quota/malformed JSON) the deterministic
`fallback_narrative()` is returned and `validation.source` reports `fallback`.
The card always states which writer produced it. Gemini requests are bounded by
`CATCHUP_GEMINI_TIMEOUT_SECONDS` (default 25 s) so a slow model cannot stall the
rail; the configured model is retried once with a fallback model id if the API
reports it is retired.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/matches/current/catch-up?mode=get_me_up_to_speed\|since_last_checked&checkpoint_id=&from_index=&to_index=&refresh=` | Card for either capability, over an explicit reference window |
| GET | `/api/matches/current/turning-points?limit=&from_index=&to_index=` | Ranked events inside a reference window |
| GET | `/api/matches/current/turning-points/{event_id}?from_index=&to_index=` | Before/after detail + navigation target |
| GET | `/api/checkpoints?match_id=` | Saved checkpoints for the viewer |
| POST | `/api/checkpoints` `{label?, delivery_index?}` | Save current (or explicit) position |
| DELETE | `/api/checkpoints/{id}` | Remove a checkpoint |
| POST | `/api/simulation/seek?delivery_index=` | Delivery-level navigation, broadcasts `STATE_RESET` |

Viewers are identified by the optional `X-MatchLens-Viewer` header (default
`demo`); Phase 0 is single-viewer by design.

## Manual generation and caching

Nothing is generated automatically. The rail used to rebuild its card on every
over boundary; that is gone, because it spent a model call per over while the
viewer read the previous answer.

- Opening a match loads saved checkpoints only. The card shows a **Build
  catch-up** button until the viewer asks for a briefing.
- The window is the reference pair `[from_index, to_index]`: start of the match
  (or the saved checkpoint) and the replay position where the viewer paused. Stop
  at 10 overs and the card covers the first 10 overs; move to 11 and the next
  build covers 11. Both indices are returned in `window`, so the UI states the
  range it summarised.
- `CatchUpService` keeps a bounded cache keyed on
  `(match, mode, from_index, to_index, checkpoint, delivery_count)`. Repeating
  the same request returns the stored card with its original `generated_at` and
  spends nothing.
- **Recap from checkpoint** is the explicit checkpoint-scoped button. It sends
  `mode=since_last_checked` with that checkpoint's `checkpoint_id`, so the
  window is the saved position to the current replay position: pause at the 10th
  over with a checkpoint saved at the 4th and the card covers 4 -> 10, with the
  first four overs excluded from the summary and from the ranked moments. The
  button prints the checkpoint it will use (`Recap Ov 4.5 -> now`) before any
  model call, and the card states how many deliveries were skipped.
- The Refresh button is the only forced regeneration: it sends `refresh=true`,
  which bypasses the card cache. It reuses the checkpoint of the card on screen,
  so a windowed recap is rebuilt over the same window.
- Turning points are cached separately per reference window, so the ranked
  moments are identical across repeated reads while the replay sits still. The
  Explorer accepts the same `from_index`/`to_index`, so it ranks only the window
  the card describes.
- The "Navigate to Over x.y" button in each turning point is front-end only for
  the demo: it highlights the moment inside the card and does not move the
  replay. `/api/simulation/seek` still exists and is still tested.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `GEMINI_API_KEY` | from `.env` | Enables the model path; without it the verified fallback writer is used |
| `CATCHUP_GEMINI_MODEL` | `gemini-3.5-flash-lite` | Narrative model (~6 s for a full-match prompt) |
| `CATCHUP_GEMINI_FALLBACK_MODEL` | `gemini-3.5-flash` | Retried once when the default model id is retired |
| `CATCHUP_GEMINI_TIMEOUT_SECONDS` | `25` | Hard ceiling per generation |
| `GROQ_API_KEY` | from `.env` | Used only by `scripts/bench_groq_catchup.py`, not by the card |
| `CHECKPOINT_DB_PATH` | `backend/data/checkpoints.sqlite` | Checkpoint store |

`backend/app/config.py` now loads the repository `.env` on import, so local
`uvicorn` runs use the key; real environment variables still win.

## Validation performed (match 1370353)

- Event extraction finds the innings break, wickets, boundaries, over surges and
  the finish; all events carry verified before/after snapshots.
- Late-joiner window at 14.0 overs of the chase: 210 deliveries, 34.0 overs,
  CSK 158/5 needing 13 off 6; turning points anchor at delivery indices
  (Dhoni 13.5, Rayudu 13.4, Rahane 11.5).
- Returning-viewer window from a checkpoint at 10.0 overs: exactly 24
  deliveries / 4.0 overs, no pre-checkpoint events.
- Real Gemini calls passed validation for both capabilities; the guardrail
  rejects an injected narrative containing `482`, `999` and a fake event id.
- `backend/tests/test_catchup.py`: 18 tests (engine, windows, grounding,
  checkpoints, both capabilities, manual cache, reference windows, checkpoint
  recap, HTTP endpoints, seek). Full suite: 30 passed.

## Is the match data enough?

Yes for everything Phase 0 claims, with three named limits. The bundle is
1,243 IPL matches / 295,732 deliveries (2007/08-2026) in Cricsheet JSON, plus the
DuckDB tables `matches`, `deliveries`, `chase_checkpoints` (12,754 checkpoints over
681 matches), `player_matchups` (18,599 batter-bowler records) and
`venue_averages` (38 grounds).

Enough for:

| Pipeline need | Source | Status |
| --- | --- | --- |
| Delivery-level navigation | one replay index per delivery | complete |
| Before/after snapshots | `MatchStateTracker` replayed to any index | complete |
| Deterministic stats (score, CRR, RRR, batter/bowler lines) | ball-by-ball | complete |
| Revised / D/L targets | per-innings `target` block (1,237 innings) | complete |
| Extras, dismissal kind, fielders, DRS reviews | delivery records (990 reviews) | complete |
| Phase and over aggregates | over grouping + `powerplays` (2,480 innings) | complete |
| Impact-player changes | `replacements` (585 deliveries) | complete |
| Event candidates and ranking | derived deterministically | complete |

Not in the data, so deliberately not claimed:

1. **No ball-tracking, pitch, shot type or field placement.** The narrative can
explain *what* changed the match (who was dismissed, how the equation moved),
not *how* the ball was bowled or where it was hit. "Why it mattered" is grounded
in before/after scoreboard context, not technique.
2. **No win probability.** `pressure_index` is an explicit 0-100 heuristic. A real
probability is derivable later from `chase_checkpoints` (target, wickets, balls,
result) without new data, but it is not part of Phase 0.
3. **No attention or viewing behaviour.** Phase 0 checkpoints are manual; automatic
"since you last checked" needs client-side signals, which no dataset can supply.

Player metadata (bowling style, batting hand, role) is also absent; names are the
only join key, and the model is never asked about attributes we do not have.

## Provider benchmark: Groq with a smaller context

`backend/scripts/bench_groq_catchup.py` runs the real `build_context` output and
the real validator against Groq's hosted open models, at three context weights
(`pip install groq` first; `GROQ_API_KEY` is read from `.env`).

| Context | Payload | Contents |
| --- | --- | --- |
| `full` | ~6.2k chars (~1.6k tokens) | current Gemini payload: both innings tables, phase table, recent overs, 10 scored events |
| `compact` | ~2.3k chars (~580 tokens) | match, window, before/now snapshots, notes, 5 events (id, label, before, after, fact) |
| `minimal` | ~1.5k chars (~380 tokens) | same minus the supporting tables, 4 events (id, fact) |

Match 1370353, 12.4 overs of the chase (`--index 202`), one call each:

| Model | `full` | `compact` | `minimal` |
| --- | --- | --- | --- |
| `openai/gpt-oss-120b` | pass 2.9 s | pass 1.7 s | pass 1.3 s |
| `openai/gpt-oss-20b` | pass 1.2 s | pass 0.8 s | reject (invented `43`) |
| `qwen/qwen3.8-27b` | pass 1.3 s | pass 1.1 s | pass 21.5 s |

Returning-viewer window 10.0 -> 14.0 overs, `compact`, three repeats: `gpt-oss-20b`
passed 3/3 at 0.97 s; `gpt-oss-120b` passed 2/3 (one rejected for an unverified
`53`) and averaged 2.1 s. Gemini's lite model takes ~4-6 s for the `full` payload
on the same prompts.

Findings:

- `compact` is the sweet spot: ~2.7x less context than `full`, all three models
  still pass, and latency drops to ~1 s. Context size is not what is limiting
  quality here; the deterministic context already carries the story.
- `minimal` starts to hurt: one model fabricated a number (the guardrail caught it
  and the card would fall back to the fact-only writer).
- The guardrail only proves that numbers exist in the context, not that they are
  used for the right thing. In one `full` run a model wrote "CS chase 214" (the
  first-innings total) while the correct target, 171, was also present, and it
  attributed two Noor Ahmad wickets to `MM Sharma`. Both narratives passed
  validation. An attribution check (players named in a `why_it_mattered` must
  appear in that event's `players`) is the cheapest next guardrail.
- Groq is not wired into the service yet: the card still uses Gemini. Switching
the default would be a config + provider change in `catchup/ai.py`.

## Next phases

1. Interface polish: per-capability framing, richer before/after visuals.
2. Turning point detail drawer using `/turning-points/{event_id}`.
3. Attention-based automatic checkpoints and video synchronisation.
4. Match Twin precedent injected into the AI context for analyst framing.
