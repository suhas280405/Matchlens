# RCB–MI 2026 flagship migration

Verified locally on 6 December 2026. This is a feature-parity migration, not a
redesign. Video mapping and footage were left unchanged.

## Reference and entry point

- Archive/Cricsheet ID: `1529297`; 10 May 2026, Raipur, IPL match 54.
- Venue data: Shaheed Veer Narayan Singh International Stadium, Raipur.
- MI 166/7 in 20 overs; target 167 in 20 overs; RCB 167/8 in 20 overs.
- RCB won by two wickets, reaching the target on the last legal ball.
- Public cross-check: [official IPL scorecard](https://www.iplt20.com/matches/9e131f2f-d6ad-4978-ad21-f15025b149a5/royal-challengers-bengaluru-vs-mumbai-indians/scorecard)
  and [Cricbuzz scorecard](https://www.cricbuzz.com/live-cricket-scorecard/152097/mi-vs-rcb-54th-match-ipl-2026).
- There are 254 recorded deliveries, including illegal deliveries. The final
  over contains ten delivery records but six legal balls; three wide deliveries
  and one no-ball must not consume the balls remaining.
- Demo opens paused at 18.0 overs: RCB 149/7, needing 18 from 12 (RRR 9.00).
  This provides two overs of playback including the final-over comeback.

Positions below are replay positions: number of delivery records already
processed, not zero-based indices of the next event. Intermediate values are
derived from the bundled ball-by-ball record; totals/result were cross-checked
against public scorecards.

| Position | Replay position | Score |
| --- | ---: | --- |
| MI after powerplay | 37 | 53/3 |
| MI innings end | 123 | 166/7 |
| RCB after 18 overs | 238 | 149/7 |
| RCB after 19 overs | 244 | 152/7; 15 needed from 6 |
| Finish | 254 | 167/8 |

## Existing features and dependencies

| Feature | Existing implementation | Migration |
| --- | --- | --- |
| Library/search/team/season filters | DuckDB catalog plus replay availability | Feature remains generic; featured ID follows configured default |
| Replay/state/score/phase pulse | ReplayMatchFeed and MatchStateTracker | Generic metadata-driven target and innings limits retained |
| Normal narrative | GeminiService plus deterministic fallback | Replaced retired model with configured catch-up Gemini model; moved calls off async event loop and set request timeout |
| Analyst Mode | Match Twin, matchup, player state and pivots | Generic; confirmed new match has results |
| Match Twin | Distinct historical matches, current-match exclusion, date cutoff | Preserved; 206 matching historical situations and three examples at entry |
| Moment Inspector | Delivery explanation and archive head-to-head | Removed old-match fallback; backend now resolves authoritative delivery and state immediately after that delivery |
| Adaptive catch-up | Shared context/events/Gemini/validation/card pipeline | Generic; both modes exercised with live Gemini |
| Checkpoints | SQLite keyed by viewer and match | Frontend explicitly requests current match checkpoints |
| Turning Point Explorer | Ranked events, snapshots, cached windows | Preserved existing preview/highlight UI behavior and backend seek API |
| Transport/WebSocket | Play/pause/step/speed/jump/reset and state messages | Pause before jumps/resets; retain connected clients across selection; stop UI playing indicator at finish; avoid duplicate recent-ball insert on manual step |
| Video | CSK–GT mapping plus existing fallback footage | Unchanged, outside migration scope |

Previous match-specific dependencies were the default/featured ID, featured
season fallback, Moment Inspector's default ID, old Gemini model selection,
and CSK–GT video mapping. Existing tests using `1370353` intentionally remain
as regression fixtures. The fixed transport shortcut to over 15 remains an
existing convenience; it is not the demo entry point.

## Configuration and deployment

- `DEFAULT_MATCH_ID` defaults to `1529297` and can be overridden by environment.
- `DEMO_ENTRY_OVER` defaults to `18` (zero-based start of over 19).
- Selection returns a `demo_entry` only for the configured flagship. Other
  library matches retain the prior frontend behavior of opening at their final
  recorded over. Selection itself still returns the start state; frontend
  explicitly jumps to the entry point.
- Added `backend/data/sample_matches/1529297.json`, copied without modification
  from the existing raw record. Deployment excludes raw files, so bundling the
  new flagship is necessary. Existing sample matches and database are unchanged.
- Existing CSK–GT revised-target behavior remains covered by tests.
- Gemini remains the provider. Adaptive generation is manual and cached;
  Normal narrative still loads on match/mode entry and explicit refresh, and
  Moment Inspector requests an explanation when opened. No per-ball model
  refresh was introduced.

## Verification

- `python -m pytest backend/tests -q`: **36 passed**, including six new migration
  cases. Covers both finals and new flagship completion, reference positions,
  real WebSocket reset/step messages, selection, catch-up, checkpoints,
  Match Twin exclusion/date filters, matchup and authoritative moment lookup.
- `npm run build`: passed after final code changes.
- Frontend lint: completed with existing-style React hook/ref warnings; no
  lint errors. Lint is advisory rather than a claim of a warning-free tree.
- Real local HTTP playback: started at position 238, played at 10x until
  completion, verified 167/8 at 20.0 and RCB winner.
- Real Gemini up-to-speed: `source=gemini`, validation passed.
- Real Gemini checkpoint recap: positions 238–254, 16 delivery records,
  `source=gemini`, validation passed. Browser showed the same bounded window.
- Browser: featured library entry, paused 18-over state, Normal narrative,
  adaptive card, Analyst comparisons, Moment Inspector, saving checkpoint,
  5x playback, completed result and stopped play indicator were observed.
- Returned browser to the flagship's paused 18-over entry after verification.

## Remaining limitations

- Existing narrative checks validate shape, event IDs and number presence;
  they do not prove every causal or player attribution claim. Live calls passed
  those checks, but broad semantic grounding is still the next foundation task.
- A browser sample exposed a zero-based wicket-over label in the older AI
  context. Fixed the milestone label and explicitly supplied one-based
  `over_number` to Moment Inspector. Also constrained its prompt against
  invented ball technique and against treating full-archive head-to-head as
  encounters preceding the replay. These prompt changes are not a semantic
  verification guarantee.
- Head-to-head remains a full-archive aggregate. Match Twin does enforce a
  replay-date cutoff. Historical matchup figures should not be described as
  knowledge available before this match.
- Turning-point Navigate buttons retain the existing highlight-only behavior.
  Backend exact seeking works, but wiring it into this UI remains separate work.
- Delivery labels currently use the record's ordinal within an over, including
  wides; the final delivery can therefore appear as `20.10`. Score overs and
  remaining legal balls are correct. Human cricket delivery-label polish is
  still needed before presenting those ordinal labels as conventional ball IDs.
- Cards remain pinned to their explicitly generated window as replay advances;
  manually refresh to request a new story. This is intentional demo behavior.
- Existing sample clips are not footage of this match. Video integration is
  deferred as requested. No deployment was performed.
