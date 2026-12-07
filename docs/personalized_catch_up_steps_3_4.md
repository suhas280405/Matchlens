# P0 steps 3 and 4

## Personalized entry

- Loading a match's saved checkpoints selects What I missed when one exists.
  Without one, Full match so far is selected and the checkpoint capability is
  disabled until the viewer saves a position.
- Loading checkpoints does not request Gemini. Saving a checkpoint resets the
  displayed briefing and selects the new interval for the next manual build.
- The primary build action reads Catch me up on what I missed and states the
  departure innings/score. Full match so far remains an explicit optional tab.
- The older Normal companion remains available in a collapsed Optional
  full-match companion disclosure; it no longer automatically requests a
  separate broad narrative when opening a match or returning from Analyst Mode.
- Cards identify the actual returned scope. Counts say deliveries, since wides
  and no-balls are records too. Generation remains manual and cached.

## Interval-only narrative context

- Since-last-checked context no longer includes cumulative innings tables or
  lifetime batter/bowler notes. Optional full catch-up retains them.
- The prompt names departure state background_at_departure and current state
  current_equation. It permits at most one short orientation sentence and
  requires progression and selected moments to describe missed play only.
- Phase summaries and recent-over descriptions are built from the slice only;
  partial overs explicitly say missed deliveries only.
- Over-level candidate events that straddle the start boundary are excluded.
  Individual deliveries in the interval remain available. This applies to the
  shared event extractor, keeping the explorer aligned with the context.
- Events and a possible innings-break transition must lie inside the selected
  window. The deterministic fallback uses the same scoped context.

## Verification and limits

Frontend production build passed. Added regression checks for the 7-to-12-over
payload, preservation of optional full context, and a partial final-over window.
Backend tests are deliberately deferred until the last P0 step, per user request;
the new checks have not yet been run. This is context isolation and prompt
control, not a guarantee that every generated sentence is semantically correct.
Stronger claim/event attribution remains step 5. Turning-point click behavior
is unchanged and remains deferred until the video decision.
