# Adaptive catch-up: manual acceptance

Automated checkpoint: 48 backend tests passed; frontend production build passed.
Three live Gemini requests returned source=gemini and passed current validation.
Exact cards are saved in `catch_up_live_verification.json`. These are sample
successes, not proof that every future model response will be correct.

Step 7 seeking remains deferred by product decision. Do not expect its preview
buttons to move replay position. Step 8 browser acceptance awaits user feedback.

## Main walkthrough (existing controls only)

1. Open the featured RCB–MI match. Expect paused RCB 149/7 after 18.0 overs,
   needing 18 off 12, target 167. If an old checkpoint exists, What I missed
   is selected. Otherwise Full match so far is selected. Opening alone must
   not generate adaptive text or expand the optional older companion.
2. Click I watched through here — save checkpoint. Expect saved innings 2,
   149/7 at 18.0; What I missed selected; any old briefing cleared.
3. Build immediately without advancing. Expect already up to date, zero
   deliveries, no moments and no Gemini request. The saved checkpoint stays.
4. Click Next ball six times while paused. Expect RCB 152/7 at 19.0,
   needing 15 from 6. The previously generated card stays frozen at its old
   window; it must not automatically regenerate on each ball.
5. Click the primary What I missed action/Refresh. Expect departure 149/7
   (18.0), endpoint 152/7 (19.0), six deliveries. The recap covers three runs,
   no wickets in that over. It must not retell MI's innings or earlier RCB
   wickets. A short score/target orientation is allowed. No invented pivotal
   moment is required for a quiet interval. The saved checkpoint remains 18.0.
6. Select Full match so far, then click Summarize full match so far. Selecting scope alone must not generate a request. Expect start-of-match scope and a broader story;
   the checkpoint remains unchanged. Return to What I missed and build again to recover the
   personalized interval. Neither action silently saves a new position.
7. Play at 5x through the finish. Expect RCB 167/8 after 20 overs, RCB winner,
   stopped playback. Wides/no-ball in the last over must not consume legal
   balls. Refresh the missed recap: 18.0 to 20.0, 16 delivery records (12 legal
   balls), 18 runs and one wicket. Earlier history is not the main story.
8. Inspect the turning points: explanations and before/after scores must refer
   to those selected events. Duplicate deliveries must not appear twice.
   Existing Navigate buttons only highlight within the card, leaving replay
   position and checkpoint unchanged. Seeking is deliberately deferred.
9. Reset the replay while retaining the checkpoint, then build What I missed.
   Expect an explicit replay-before-checkpoint message, an empty interval and
   the saved checkpoint retained. The viewer must explicitly save to replace it.

## Exact first-innings example

The current UI has no arbitrary innings/over jump picker. To set up this case,
use these PowerShell commands while the app and WebSocket are connected:

```powershell
Invoke-RestMethod -Method Post 'http://127.0.0.1:8000/api/simulation/jump?over=7&innings=1' | Out-Null
```

Save through the UI. Expect MI 57/3 at 7.0. Then run:

```powershell
Invoke-RestMethod -Method Post 'http://127.0.0.1:8000/api/simulation/jump?over=12&innings=1' | Out-Null
```

Build What I missed. Expect MI 102/3 at 12.0; interval positions 43–74,
31 delivery records, five overs, 45 runs, zero wickets. Only overs 8–12 should
be narrated. Full match so far may include the first seven overs when requested.

## Across the innings break

Use the same jump command with over=19&innings=1; save via UI. Jump to
over=2&innings=2, then build. Expect interval 117–136, MI finishing 166/7,
target 167, RCB 18/1 after two overs. Kohli's dismissal is inside this interval;
earlier MI wickets must not be presented as newly missed.

## Report format

For each discrepancy, send the step number, displayed departure/end positions,
Gemini or Verified facts badge, expected behavior versus actual behavior, and
the exact misleading text if relevant. Wording and moment selection can vary;
scores, interval boundaries, checkpoint persistence and writer labels cannot.
If Verified facts appears, the fallback is working, but report its Guardrail
message so we can assess why Gemini was rejected. Do not share API keys.

## Recap consolidation and event display update

- Catch-up is the primary companion tab. It has one build/update action and one
  save-checkpoint action. Scope selection alone does not call Gemini.
- The previous companion remains under Analyst > Advanced (collapsed by default).
- Progression and tactical detail are under More match context.
- Raw delivery ordinals remain API/clip identities. Display cricket notation uses
  legal balls, with wd/nb suffixes for illegal deliveries; B Kumar's final-over
  six is 19.4. The final-over aggregate compares 152/7 with 167/8 (15 team runs).
- Refresh the page and rebuild old briefings to see corrected event snapshots.
