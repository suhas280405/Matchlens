# Analyst history after a direct seek

## Reproduced failure

Opening Analyst mode, then using **Over 15**, left the embedded older tools on
“Loading precedents…” and “Searching historical IPL situations…”. Seeking starts
a new replay generation, which correctly clears old intelligence, but the loader
effect watched only the match and mode. It never ran again for the new cursor.
Additionally, a failed head-to-head request discarded a successful history request.

The Over 15 shortcut intentionally means the **start** of the 15th over:
innings two, 14.0 overs, RCB 110/4, needing 57 from 36 balls. After 15 completed
overs the situation is 118/4, needing 49 from 30. Neither navigation meaning changed.

## Focused changes

- Refresh the older tools when the replay generation or delivery position changes.
- Ignore superseded responses and handle matchup/history failures independently.
- Feed the featured demo's embedded history display from the same reviewed cache
  as the newer History section. Its original filtering/ranking is unchanged.
  The older DuckDB pool is incomplete and can include tied games; mixing it with
  the curated cache produced conflicting counts and examples on the same screen.
- Other local matches retain their existing history engine and playable replays.

No changes to backend scoring, replay commands, browser isolation, AI prompts,
checkpoint logic, video, highlights, historical cache contents or cache generation.
The endpoint for the older DuckDB history engine remains compatible.

## Verification

- 50 frontend tests passed, including new seek-refresh, obsolete-response and
  independent-failure regressions, plus consistency at 14.0/15.0 overs and across
  all 255 cached positions.
- 79 backend tests passed, including session isolation, replay, checkpoints,
  catch-up validation and Analyst cache safeguards.
- Default local and deployment-flag frontend production builds passed.
- Targeted lint: no errors; existing App hook/memoization warnings remain.

Live browser verification is performed after deployment: open Analyst before a
seek, use Over 15, expand the older tools, compare History, step a ball, repeat
the seek, reset, and confirm the library still has one demo and four previews.
