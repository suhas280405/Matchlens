# MatchLens Analyst Mode data foundation

Audit date: 7 December 2026. Scope: the local IPL archive, DuckDB database, replay pipeline and the agreed Analyst Mode features.

MatchLens already has enough historical source data for contextual player records, batter versus bowler analysis, delivery-based tactical metrics, charts and comparable chases. The first requirement is a complete, reproducible import with correct cricket definitions. Buying another historical dataset would not resolve the current ingestion gaps. Player styles, confirmed initial lineups, conditions and reported tactical explanations require additional evidence.

The application and cricket database were left unchanged during this audit. Findings are reproduced by `python backend/scripts/audit_analyst_data.py`; the machine-readable evidence is in [analyst_data_audit.json](analyst_data_audit.json). Reconciliation establishes consistency with the local raw archive, not independent verification of every historical scorecard.

## Existing data coverage

| Item | Local coverage | Implication |
| --- | --- | --- |
| Match catalog | 1,243 matches; 18 April 2008 through 31 May 2026 | Catalog coverage must not be presented as delivery coverage. |
| Raw Cricsheet JSON | 1,243 files; 295,732 delivery records | Historical source files for the missing imports are already available. Records include illegal deliveries and Super Overs. |
| DuckDB deliveries | 163,532 records from 685 matches | 558 catalog matches have no delivery rows; one additional match has only a partial import. |
| Seasonal delivery coverage | Full record counts for the locally available 2017–2026 matches; 19 partially/fully imported matches in 2008; none in 2009–2016 | Current aggregates omit a substantial portion of older player histories. Matching counts alone do not certify correct derived fields. |
| Matchup aggregates | 18,599 batter–bowler pairs | Built from the incomplete delivery table, grouped by names and without an as-of date. |
| Venue aggregates | 38 venue labels | Based on incomplete history; current lookup uses a partial name match. |
| Chase checkpoints | 12,754 snapshots | Need rebuilding with recorded targets, innings limits and explicit outcome treatment. |
| Bundled replay files | Three; all semantically match their corresponding raw files | Deployments without the full raw folder cannot use the other raw matches as replays. A rebuilt analytical database can still supply their historical statistics. |

The public [Cricsheet downloads page](https://cricsheet.org/downloads/) lists 1,243 IPL matches on the audit date, matching the local file count. This is agreement with the available archive, not proof that every scheduled IPL fixture has complete ball data.

All local raw files include match participants, player registry IDs, toss information, dates and venues. There are 1,237 innings with target metadata, 2,480 with powerplay metadata, 34 Super Over innings and eight innings with recorded miscounted overs. Replacement details occur on 585 deliveries, including 557 replacement entries labelled `impact_player`. The existing replay loader does not retain most of these fields.

## Contextual player records

For a Mumbai Indians batter facing RCB, present two separate questions:

1. How has this batter performed against RCB? Label whether this includes all the batter's IPL teams or only Mumbai Indians.
2. How has this batter performed against the current bowler? Default to their IPL encounters across the bowler's teams; optionally restrict to the bowler's current franchise.

Use the current match context to select these comparisons automatically. Career summaries are optional drill-downs. Do not silently combine all filters: opponent plus current franchise plus venue plus phase may leave an uninformative sample.

The following figures are calculated from the local raw files before 10 May 2026, excluding the demo match and Super Overs. RCB includes both Bangalore and Bengaluru names. Player identity uses registry IDs, not a fuzzy name match.

| Comparison | Batting appearances with a faced delivery | Batter runs | Balls faced | Strike rate |
| --- | ---: | ---: | ---: | ---: |
| Rohit vs RCB, all his IPL teams | 34 | 867 | 632 | 137.18 |
| Rohit playing for MI vs RCB | 26 | 648 | 454 | 142.73 |
| Rohit vs Bhuvneshwar, across all their IPL teams | 17 | 96 | 72 | 133.33 |
| Rohit vs Bhuvneshwar while Bhuvneshwar represented RCB | 2 | 11 | 8 | 137.50 |

The existing database produces only 15 appearances and 404 runs for the first comparison, and 11 appearances and 82 runs for the third. These are concrete examples of undercoverage. They should not be published as complete IPL records until the import is repaired. The player–bowler figures in this audit have not been independently reconciled against an external historical scorecard service.

For the demo, show the opponent record and bowler matchup with explicit scopes; allow the user to select the MI-only opponent record. Retain broad and narrow samples rather than implying that eight balls establish an advantage.

## Feature readiness

“Available” below means derivable after import and metric repairs; it does not mean the feature is already implemented.

| Feature | Available evidence | Missing work or evidence | Readiness |
| --- | --- | --- | --- |
| Player vs current opponent | Delivery participants, opposing team, match date, runs and wickets | Complete import, franchise aliases, player IDs, date cutoff and innings summaries | Available locally |
| Player vs current bowler | Batter/bowler identities, runs, extras and dismissal details | Correct balls faced and bowler-attributed dismissals; chronological aggregation | Available locally |
| Recent form | Chronological innings, batting and bowling events | Last five/ten qualifying innings or appearances, role/phase context, explicit not-out handling; date-only data cannot order same-day fixtures reliably | Available locally |
| Venue and phase splits | Venue labels, delivery order, powerplays and innings metadata | Venue identity mapping, recent-era filters, correct shortened-match phases | Available locally |
| Pace/spin and handedness splits | Stable player identities | Verified bowling style, bowling arm, batting hand and role with source provenance | External metadata required |
| Bowling resources | Legal deliveries already bowled, participants, replacement events, innings limits | Initial XI, active substitutions, rule set, quota calculation and availability status | Partly available locally |
| Partnership, strike rotation and scoring trends | Batter/non-striker sequence, wickets, runs and extras | Partnership boundaries, precise denominators and phase/role baselines | Available locally |
| Worm, Manhattan and phase charts | Ordered deliveries from both innings | Reusable series from the same corrected metrics; annotate revised targets | Available locally |
| Match Twin and comparable chases | Historical deliveries, results, targets and limits | Correct checkpoints, distinct-match sampling, outcome exclusions, rule/era and similarity limits | Available locally after repair |
| Venue context and toss facts | Recorded venue, toss winner and decision | Full import and representative comparison groups | Available locally |
| Weather and potential dew | Match date, city/venue label | Coordinates, match start time/timezone, weather records or forecasts and issue times | Additional source required |
| Actual pitch, dew observations and captain reasoning | No dedicated local evidence | Timestamped reports or statements with citations | Additional source required |
| Simple what-if scenarios | Score, wickets, target, balls remaining and resources | Deterministic recalculation; label hypothetical assumptions | Available locally |
| Win probability and predicted bowling plans | Historical outcomes and match state | Defined model, chronological holdout evaluation, calibration and uncertainty | Modelling work required |
| Ask Analyst | Structured data can answer supported statistical questions | Bounded query tools, evidence payload, as-of state, source citations and unsupported-question handling | Database questions first |
| Line/length, shot maps, field placement and technical weaknesses | Not present in local raw delivery fields | Licensed tracking or verified manual event annotation | Defer |

## Data correctness issues to resolve first

1. **Incomplete base import.** Match `336000` has 249 raw delivery records but only 137 in DuckDB. Another 558 matches have no delivery records. The existing `download_and_ingest.py` refreshes aggregates but does not contain a complete base-table import; running it will not fill those gaps. Its download/extraction shortcuts also do not implement a reliable source refresh.
2. **Legal-ball errors.** Comparing seven core fields at common delivery coordinates finds 1,369 unequal `legal_ball_num` values across 26 matches. The other six compared fields agree at those coordinates. The errors begin around mixed extras in inspected examples; preserve the full extras object rather than selecting one type. The raw archive has 28 deliveries with multiple extra types.
3. **Metric definitions.** Current matchup SQL counts every delivery record as a ball faced, including wides. Separate batter balls faced from bowler legal balls. Credit wickets only for the appropriate dismissal types and dismissed player; exclude run-outs from bowler matchups. Current SQL also admits retired-out/obstructing-the-field events. Boundary counts must respect `runs.non_boundary`, which occurs on 29 raw deliveries.
4. **Time leakage.** Current matchup and venue aggregates have no date cutoff. Historical comparisons must use matches before the replay's match date and exclude the current match. In-match statistics use only deliveries already viewed. Cache keys must include these bounds. The existing Match Twin query already applies current-match exclusion and a date cutoff; preserve them.
5. **Chase metadata.** Current checkpoint construction assumes 120 balls and first-innings total plus one. Eight checkpoint matches (105 rows) disagree with the recorded target; 12 checkpoint matches (149 rows) have a shortened recorded chase allotment. These groups overlap. The 2023 final has a recorded target of 171 in 15 overs, while its existing checkpoints use 215. Across raw files, 34 matches have a chase target allotment below 20 overs and 23 have a recorded target different from the first-innings total plus one. Recorded final target metadata alone may not reconstruct the timing of every mid-innings revision; mark that limitation explicitly.
6. **Outcomes.** Preserve `result`, `method`, `winner`, eliminator and Super Over flags. Twelve checkpoint matches (205 rows) have no `winner` in the raw outcome; inspected examples include regulation ties with a separate eliminator winner. A no-result, an unsuccessful chase and a regulation tie must not collapse into one loss label. Define whether comparable-chase success concerns the regulation chase or the eventual match winner.
7. **Participants and eligibility.** The raw participant list includes players involved later in the match, not just the starting XI. The demo lists 12 participants per side. Do not expose future Impact Player choices or assume every listed player is currently eligible. Apply replacement events only when their delivery is reached.
8. **Identity and venues.** Store player registry IDs and source names, plus explicit franchise and venue aliases. Merge Bangalore/Bengaluru under RCB while retaining original labels. Do not merge separate franchises merely because they share a city. Replace partial venue-name matching with a resolved venue ID.

## Recommended data sources

| Need | Recommended source | Use and constraint |
| --- | --- | --- |
| Historical IPL scoring events | Existing [Cricsheet JSON archive](https://cricsheet.org/downloads/) | Re-import existing files first. Record source version, revision and content checksum. Refresh into staging and reconcile changes. |
| Player identity and external IDs | Match registry plus [Cricsheet Register](https://cricsheet.org/register/) | Connect name variations and supported external identifiers. The Register is an identity bridge, not a bowling-style dataset. Do not assume it maps every provider. |
| Bowling styles and player roles | [Sportmonks player endpoint](https://docs.sportmonks.com/v2/cricket-api/our-api/players/players) | Documentation includes `battingstyle`, `bowlingstyle` and position. API-key access and a verified provider-ID mapping are required. For a small demo, a reviewed, cited metadata file for its participants is sufficient. Keep unknown values unknown. |
| Future live feed and lineups | [Sportmonks IPL API](https://www.sportmonks.com/cricket-api/indian-premier-league-api/); [CricketData](https://cricketdata.org/) as an alternative to evaluate | Providers advertise ball data and squads/lineups. Test actual IPL entitlement, correction semantics, event order, substitution timing, latency and reuse terms with an authenticated sample before selecting one. No account or paid plan was activated for this audit. |
| Weather around a replay | [Open-Meteo Historical Weather](https://open-meteo.com/en/docs/historical-weather-api) | Location/time-based reanalysis provides environmental estimates, not stadium dew observations. Keep it labelled retrospective. |
| Forecast known at the replay moment | [Open-Meteo archived forecasts](https://open-meteo.com/en/docs/historical-forecast-api) and individual model runs | Archive coverage begins around 2022. A replay requiring forecasts known at the time needs an issue-time-selected run; a stitched historical series is insufficient for that guarantee. |
| Match rules and quotas | [Official IPL playing conditions](https://www.iplt20.com/playing-conditions) for the relevant season | Version resource calculations by competition, season and innings length. Verify the applicable document before implementing quota and substitution rules. |
| Pitch reports and captain explanations | Official match coverage, press conferences or permitted broadcast reports | Save short attributed claims, source URL and publication/observation times. Use an explicit unavailable state when no verified report exists. |

Cricsheet JSON is covered by Open Data Commons Attribution; the site's separate CC BY licence applies to XML. Preserve attribution and source notices according to the [licensing page](https://cricsheet.org/licensing/). Open-Meteo permits evaluation/prototyping on its free tier; commercial access and historical-product availability depend on the selected plan, as described on its [pricing page](https://open-meteo.com/en/pricing). Provider capabilities above were checked in public documentation, not through authenticated API calls.

## Foundation to build before interface features

Keep the existing database in place while building a versioned staging database from the immutable raw files. Validate it before switching the application to it.

The minimum analytical model should retain:

- **Matches:** source ID, dates, competition/season, canonical teams/venue, toss and full outcome metadata.
- **Innings:** batting/bowling teams, scheduled and target overs, target runs, Super Over flag, powerplays, miscounted overs and absent-hurt metadata.
- **Deliveries:** stable source order and display label; participant IDs; separate extras components; batter/total runs; boundary flag; legal-ball and ball-faced flags; cumulative state derived consistently.
- **Wickets and replacements:** separate event records with player, kind/reason, team and effective delivery. Preserve all events even when a delivery has more than one.
- **Players and aliases:** Cricsheet ID, source names, reviewed display name, provider crosswalks and optional sourced hand/style/role attributes.
- **Participants:** observed match participants plus a separately sourced starting XI and time-bounded eligibility. Participant presence alone must not imply a confirmed lineup.
- **Venues and aliases:** canonical ID, labels, reviewed coordinates and timezone.
- **Source provenance:** URL or file, checksum, revision, retrieved time, publication/effective time where applicable, and coverage status.

Derived innings summaries should power recent form and opponent records. Date-aware delivery queries should power player matchups and phase splits. Both should use one shared definition of runs, balls, dismissals and phases. Every result should carry sample size, scope, cutoff and source revision so Gemini and the interface receive the same evidence.

The readiness checks are:

1. Every available source delivery imports once, with exact source-coordinate and core-value parity. Catalog-only and source-missing matches are explicitly labelled. A clean database can be rebuilt using the documented command without relying on a previously populated DuckDB file.
2. Mixed extras, legal balls, batter balls, non-boundary fours/sixes, run-outs, retired players, revised targets, miscounted overs, Super Overs and no-results have explicit verified behaviour. Quarantine unsupported cases from affected analytical products rather than quietly approximating them.
3. Rohit vs RCB resolves both franchise names; all-team and MI-only scopes are distinct. Rohit vs Bhuvneshwar uses identity IDs and exposes all-team versus RCB-only samples. Replay cutoffs exclude the demo match and later matches.
4. Match Twin targets and limits reconcile with retained source metadata; candidates use comparable regulation situations and valid outcome labels. Outcomes do not leak into input features. Each historical match contributes once.
5. The demo's starting XI, replacement timing and bowling styles are verified or explicitly unknown. Resource views distinguish remaining quota from confirmed availability.
6. Analytical queries remain within a measured response-time budget on the deployment hardware. The deployed artifact includes the rebuilt historical data needed by queries, not only the three replay files. Cache versioning prevents stale aggregates after a data refresh.

These checks establish the ground for the core Analyst demo. Weather and reported conditions can be added independently; their absence should not block opponent records, matchups, bowling-quota tracking or delivery-based analysis.
