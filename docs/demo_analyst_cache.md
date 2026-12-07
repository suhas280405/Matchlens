# RCB MI Analyst demo cache

The first demo uses IPL match 54, RCB vs MI, played in **Raipur on 10 May 2026**. The cache is ready for building the Analyst interface. It contains the match's sourced context and precomputed cricket data, so the demo needs no external data requests. DuckDB and the existing Normal Mode behaviour are unchanged.

## Included data

| Content | Coverage |
| --- | --- |
| Match facts | Venue, scheduled start, toss and both confirmed starting XIs |
| Pitch | Published pre-match expectation of early movement/bounce and easier batting once settled |
| Weather | Published forecast, evening humidity range, and possible dew; exact temperature and observed dew are unknown |
| Players | 24 participants with stable IDs, display names, batting hands and sourced bowling styles where applicable |
| Historical context | 1,221 local IPL matches before 10 May; current/later matches excluded |
| Player records | Current-opponent batting/bowling, current-franchise scope, phase splits and last ten qualifying batting/bowling appearances |
| Matchups | 47 observed historical pairings between this match's participants; absent pairings mean no covered history |
| Venue | Six previous IPL matches in the local Raipur archive; average first-innings score 146.3 |
| Replay | 254 deliveries and 255 states, including the initial state |
| Bowling resources | Active lineup, used bowlers, balls bowled, remaining four-over quota and time-bounded substitutions |
| Charts and tactics | Delivery events for progression/over charts, wickets, partnership state and current chase equation |
| Comparable chases | Up to three historical examples per chase state, distinct-match sample size and labelled historical success rate |
| What-if scenarios | Explicitly synthetic assumptions for next-over runs and heavier dew; no invented predictive probabilities |
| Post-match explanations | Sourced surface description and Bawa captaincy explanation, returned only after replay completion |

The entry at delivery 238 is **RCB 149/7, needing 18 from 12**. Bumrah has six quota balls remaining, Bawa twelve; Bosch and Chahar have completed their four overs. Krunal has just been dismissed: the cache does not invent the incoming batter or reveal the next bowler. `current_batters` excludes dismissed players; the `last_delivery_*` fields describe the ball just seen rather than claiming the next strike order.

## Cache files and API

- [1529297.editorial.json](../backend/data/demo_cache/1529297.editorial.json): concise source references, conditions, starting XIs and reviewed player metadata.
- [1529297.json](../backend/data/demo_cache/1529297.json): generated data, approximately 1.8 MB formatted JSON.
- [build_demo_analyst_cache.py](../backend/scripts/build_demo_analyst_cache.py): one-time offline builder using existing raw files. Run `python backend/scripts/build_demo_analyst_cache.py` after changing editorial data.
- [demo_cache.py](../backend/app/data/demo_cache.py): cached reader. The application does not need raw archive files to serve the built cache.

`GET /api/matches/current/analyst-cache` returns context for the selected match at the current replay position. It includes the snapshot, visible delivery events, known participants, historical records, conditions, sources, definitions and computed hypothetical equations. Future Impact Player changes and post-match interviews are withheld. A selected match without a prepared cache returns 404 rather than reusing RCB–MI data.

The featured match's Analyst interface consumes this endpoint. It includes bowling resources, contextual player records and matchups, historical twins, conditions, scoring patterns and simple next-over scenarios. Existing Analyst tools remain accessible in a disclosure, and other matches use the original Analyst view. Two further demo matches can receive their own cache files once selected; their data is not prepared yet.

Player exploration follows the surviving batter by default. Selecting a player pins that exploration until **Follow live players** is chosen. Opponent records distinguish the current franchise from all franchises; phase breakdowns explicitly cover all franchises. Recent appearances include dates and opponents, with five shown initially and up to ten on request. Matchup selection is linked to the selected player's batting or bowling role.

Live tactical analysis offers last-six, last-twelve and innings-so-far windows. It shows dot-ball share, scoring rate versus the preceding equal-sized window, wickets, and boundary/other-batter/extras contributions. Windows count legal balls, including all extras since the preceding legal ball and any trailing illegal deliveries. Comparisons require two complete windows. Events carry `boundary_runs` from the raw delivery's runs and non-boundary flag, so an all-run four is not classified as a boundary. These metrics describe replayed scoring; they do not predict the next delivery or assign a subjective pressure score.

Visual analytics now offers five selectable views: innings progression with wicket markers and a completed-over comparison slider; comparative runs per over with wickets and incomplete-over labels; current versus required run rate; wicket-partnership progression with a numerical table; and phase comparisons with runs, wickets, legal balls and scoring rates. Only visible events are used, so future chase overs show “Not reached yet”. Inspecting a chart does not seek the replay. Partnership totals include extras and runs on a wicket delivery, with each new stand starting at zero. Win probability is deliberately unavailable until a validated model exists.

Tactical analysis also includes phase-filtered bowling effectiveness (legal balls, attributed wickets/runs, economy and dots) and an evidence-based tactical reading of the last two overs, bowling changes, exhausted quotas and the current stand. Earlier spells remain visible when a bowler is substituted out; remaining resources still list only the active lineup. `bowler_runs` and `bowler_wickets` are derived from raw deliveries so byes, leg-byes and run-outs are attributed correctly. Explanations are deterministic analyst interpretations; no captain intent, field placement, medical availability or future bowling choice is invented.

Historical intelligence now explains the Match Twin pool and ranking, offers an example selector, compares runs/balls/wickets/required rate against the replay situation, and shows the historical result with its limits. Recent RCB–MI meetings are available even before the chase. Current surviving batters also receive pre-match delivery samples from comparable full-length, unrevised, untied chases, using the situation before each historical delivery and the same tolerance windows. Records cover all opponents and franchises, count distinct matches separately from qualifying deliveries, and describe selected deliveries rather than whole innings, batting averages or pressure success ratings. At the entry Shepherd's covered sample is only six balls from one match, so it cannot support a broad claim about pressure ability.

For this tactical/history checkpoint, the production build, targeted lint and four existing cache tests pass. Bowling figures reconcile with active resource figures and phase contributions across all 255 positions; prior cache values are preserved, and comparable player samples exclude this match and later fixtures. The expected-real-world-versus-actual behaviour review is intentionally deferred to the next joint testing step. No Ask AI or tactical-outlook features were added in this checkpoint.

Browser verification covered all five chart choices, the comparison slider at a future chase over, next-ball updates, backward seeking and reset to the empty initial state. Chart selection persisted during replay changes. A direct reconciliation across all 255 cache positions confirmed that innings, over, phase and partnership contributions agree with the snapshots and that the second innings is absent before it begins. Frontend production build and targeted lint passed. No new test files were added.

At the 18-over entry, the last twelve legal balls contain 18 runs, one wicket, five dots (41.7%), and twelve boundary runs (66.7% of team runs). The window includes one wide, so it contains thirteen delivery records. Its 9.00 run rate is down 1.50 from the preceding window. The last-six view contains twelve runs from two sixes, four dots, and one wicket. Chrome checks exercised all three scopes, next-ball updates, backward seeking, reset, and the first-ball partial window. Initial state shows an empty message, and incomplete samples withhold acceleration comparisons. Metrics were compared independently with raw deliveries at eleven replay positions; the four existing cache checks, frontend build and targeted lint passed. No new test files or external AI calls were added.

## Sources and labels

The confirmed XIs, start time and toss were checked against [Cricbuzz match facts](https://www.cricbuzz.com/cricket-match-facts/152097/rcb-vs-mi-54th-match-indian-premier-league-2026); final scores and individual figures already have the local reference fixture and [Cricbuzz scorecard](https://www.cricbuzz.com/live-cricket-scorecard/152097/mi-vs-rcb-54th-match-ipl-2026).

Pitch expectations are paraphrased from [Business Standard's match preview](https://www.business-standard.com/cricket/ipl/ipl-2026-rcb-vs-mi-pitch-report-highest-score-raipur-stadium-stats-126050900700_1.html). Weather expectations come from the [Times of India preview](https://timesofindia.indiatimes.com/sports/cricket/ipl/ipl-2026/today-ipl-match-csk-vs-lsg-predicted-playing-xi-head-to-head-toss-timing-pitch-report-raipur-weather-update/articleshow/130985890.cms). These are forecasts, not measured ground conditions. The toss rationale is explicitly an analyst interpretation, not a fabricated captain quote.

Most player hand/style metadata comes from the [official IPL auction list](https://www.iplt20.com/cms/files/jot2qw8s50z1/6E2lO7kLr5D84oVOWK5ObY/528abc7f4c308e5454e22988a2081107/IPL_2025_Auction_List_Nov_19.pdf), supplemented by reviewed BCCI, MI and RCB profiles linked in the editorial file. Only stable profile attributes were retained; current career numbers and later team information were excluded. Player types classify bowlers, not the type of every historical delivery. No complete pace/spin weakness claim is precomputed from this limited metadata set.

Historical statistics are computed directly from local Cricsheet files. This avoids relying on the incomplete DuckDB import without rebuilding the whole database. Batter balls exclude wides; legal balls exclude wides and no-balls. Boundary flags and bowler-attributed wickets are handled separately. Full definitions travel with the API response. No complete career totals are included in player cards' historical data.

Match Twin uses full-length, unrevised, untied chases with a recorded winner, from before the featured match. Each match contributes its closest checkpoint once. Its percentage describes the selected historical comparison group, not a calibrated live win probability. A rate is withheld below ten matches. The historical venue sample is small and spans old seasons, so it must not be labelled today's par score.

## Verification

Cache checks cover the Rohit–RCB and Rohit–Bhuvneshwar examples, date cutoffs, hidden future substitutes and interviews, the 18-over entry, remaining bowling quotas, explicit synthetic labels, and selected-match API behaviour. The existing backend regression suite passed during the cache integration.

The contextual player UI was checked in Chrome on 7 December 2026: Rohit's MI-only RCB record (648 runs, 454 balls) changes to the all-franchise record (867 runs, 632 balls); phase rows retain their explicit scope; the Bhuvneshwar pairing shows 96 runs from 72 balls and one bowler dismissal. Selecting an uncovered pairing shows an empty state. Last-five/last-ten expansion, batting/bowling selection, following live players, advancing deliveries, seeking to the death overs, and returning to Normal Mode were exercised. Pinned player/matchup selections survive delivery updates and seeks; preserving layout during refresh also avoids a scroll reset. Switching through the library to the uncached GT–RCB final shows the original Analyst tools, and returning to RCB–MI restores the featured cache at 149/7. Production build and targeted frontend lint pass. No new automated test suite or paid AI calls were needed for this UI step. Mobile device emulation and AI answer quality were not checked in this stage.
