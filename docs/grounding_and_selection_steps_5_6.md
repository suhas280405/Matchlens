# P0 steps 5 and 6

Implemented event-local explanation checks: non-empty explanation, numeric
facts present in that event, and known player names belonging to that event.
Added checks for scoreboard pairs and explicit chase-target phrases so an
incorrect relationship cannot pass solely because its numbers occur elsewhere.
Rejected Gemini output continues through the existing deterministic fallback.
The prompt now supplies event player names explicitly.

The catch-up card now uses the narrative's selected event IDs and order for
the explorer, instead of independently taking Python's top three. Python
still extracts/ranks candidates and supplies facts. Duplicate delivery records
are collapsed, and innings-break context is excluded from playable moments.
When no playable selection exists, deterministic ranked candidates are used.
The standalone deterministic explorer API remains available without a Gemini
request. Navigation clicks remain unchanged pending the video decision.

These are targeted rule checks, not general semantic verification. Alias names,
unrecognized players, implied causal claims and arbitrary sentence structures
can still evade them; live output review remains required in the final demo
verification. Event-local numeric checks may conservatively reject useful
broader comparisons; the fact-based fallback preserves availability.

Added grounding regressions. Backend tests and live model evaluation remain
deferred to the final P0 verification step as requested. No claims of a passing
test run or measured model accuracy are made for these changes yet.
