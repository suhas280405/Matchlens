# P0 steps 1 and 2: viewing windows and match reference

## Accepted product scope

One viewer, one manually saved viewing checkpoint, one contiguous missed
interval. Saving means “I watched through this delivery.” Catch-up generation,
reading a recap and requesting a full summary never advance the checkpoint.
The viewer explicitly saves a new position when appropriate.

The checkpoint-based experience is primary when a valid checkpoint exists;
full match-so-far is optional. Changing UI prominence is P0 step 3, not part of
this change. Separating all model background from interval storytelling is
step 4; this document does not claim narrative leakage has been solved.

Turning-point click behavior is deferred until demo video integration and a
further product decision. Existing navigation behavior is unchanged.

## Boundary contract

Indices are delivery-record counts, including wides and no-balls. A checkpoint
at position N means records 0 through N−1 have been watched. A recap ending at
position M includes records N through M−1: Python slice `[N:M]`. Thus the saved
delivery is excluded and the latest replayed delivery is included. Events use
zero-based delivery indices; an event at index N is the first eligible event.
This indexing is independent of the eventual navigation-click behavior.

| Situation | Behavior |
| --- | --- |
| Checkpoint before current position | Recap the missed interval |
| Same position | Empty window, “already up to date”; no Gemini request |
| Replay rewound before checkpoint | Empty window with explicit rewind message; checkpoint retained; no Gemini request |
| No checkpoint | Existing compatibility behavior: full match-so-far with an explanatory note |
| Checkpoint belongs to another match/viewer | Never use that position as the interval start; existing full-summary fallback is labeled |
| Across innings break | One chronological interval spanning both innings; target remains metadata-driven |
| Explicit future endpoint | Clamp to the current replay position; never include unplayed deliveries |
| Full match-so-far requested | Start at zero; leave checkpoint unchanged |
| Multiple saves in the same second | Latest insertion wins consistently in both latest lookup and checkpoint list |

The card freezes the reference window at request time. Continuing playback does
not silently regenerate a story. Generation remains manual and cached.

## The user's first-innings scenario

For this match, saving at 7.0 overs means position 43 and MI 57/3. Returning at
12.0 overs (the start of the 13th over) means position 74 and MI 102/3.
The selected window is `[43:74]`: 31 recorded deliveries, 30 legal balls,
45 runs, no wickets. Earlier deliveries are excluded from event extraction
and interval phase aggregates. These intermediate values are source-record
derived, not independently certified by the public final scorecard.

## Reference truth and provenance

The checked-in [reference fixture](../backend/tests/fixtures/rcb_mi_2026_reference.json)
contains explicit expected batting figures (runs, balls), bowling figures
(legal balls, conceded runs, wickets, maidens), innings extras, reference
positions and selected before/after moments. Tests do not regenerate expected
player figures from the engine being tested.

Public sources:

- [Official IPL scorecard](https://www.iplt20.com/matches/9e131f2f-d6ad-4978-ad21-f15025b149a5/royal-challengers-bengaluru-vs-mumbai-indians/scorecard)
  confirms identity, venue, totals and result.
- [Cricbuzz scorecard](https://www.cricbuzz.com/live-cricket-scorecard/152097/mi-vs-rcb-54th-match-ipl-2026)
  cross-checks batting, bowling, extras and wicket scores. Archive abbreviations
  map to the scorecard names (for example B Kumar/Bhuvneshwar Kumar and
  Rasikh Salam/Rasikh Salam Dar).
- Bundled Cricsheet record `1529297.json` supplies exact event indices,
  intermediate positions and delivery ordering. Those index mappings were
  recorded from the source, not claimed to be present in public scorecards.

Both innings have 120 legal balls. MI finish 166/7; RCB target 167 in 20 overs,
finish 167/8 and win by two wickets. There is no revised target or super over.
The final over has three wide deliveries plus one no-ball (four illegal
records), not four wide deliveries as an earlier migration description stated.

## Corrections made

| Fact/behavior | Before | After |
| --- | --- | --- |
| R Shepherd balls faced | 10 | 11, including the no-ball faced |
| C Bosch maidens | 0 | 1 |
| Catch-up bowling summaries | Included byes/leg-byes in conceded runs | Exclude those extras from bowler runs |
| Rewind recap | Described checkpoint as current location; labels could disagree | Explicit rewind message and consistent actual window labels |
| Empty recap | Could call Gemini | Deterministic response without a model request |
| Future endpoint | Could include deliveries ahead of replay | Bounded to actual current position |
| Same-second saves | List and latest could disagree | Stable insertion tie-break |

Team scores and raw match records were unchanged. Existing shortened-match
regressions remain part of the full backend suite. No live Gemini calls are
needed to establish these deterministic contracts.

## Verification

`python -m pytest backend/tests -q`: 44 passed. This includes the existing
CSK–GT revised-target and 2019 final regressions, plus eight new reference and
window cases. No frontend or navigation changes were made in these steps.
