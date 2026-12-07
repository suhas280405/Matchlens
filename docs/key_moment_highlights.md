# Key-moment highlights demo

The local RCB–MI highlights video is an independent, on-demand clip player.
It has no connection to replay clock, speed, checkpoint, score or delivery
seeking. The RCB–MI main stage now also shows the supplied highlights file with
independent native controls, replacing the old standby footage for this match.
The tracker score is shown separately from the video. Opening a moment clip
pauses the main highlights player to prevent overlapping audio; it does not
pause or seek the match tracker. Other library matches retain their footage.

Only the user's timestamped transcript was read. No video frames, audio,
transcription model or full-video analysis were used. Transcript names/scores
contain errors; event identity comes from recorded deliveries, while transcript
timestamps provide provisional clip bounds. Visual accuracy is awaiting manual
acceptance and must not be represented as verified frame-accurate timing.

The mapping is `frontend/src/data/rcbMiHighlights.json`: 17 anchor deliveries,
including wickets from both innings, B Kumar's final-over six and the final
two runs plus run-out review. Each entry includes delivery index and exact
innings/over/ordinal/batter/bowler identity. Whole-over surge and consecutive
wicket events have expanded bounds in `highlightClips.js`. Ambiguous ordinary
boundaries have intentionally not been guessed from generic commentary.

## Player behavior

- Mapped turning points and inspected timeline deliveries show Watch highlight.
- Opens a native modal with the chosen event name, start/end timestamps,
  transcript-timing label, native video controls and Replay this highlight.
- Starts at the mapped timestamp and pauses at its endpoint. Autoplay may
  require pressing native Play, depending on browser policy.
- Close or Escape returns to the prior UI. Opening/closing the clip makes no
  simulation or checkpoint API requests. Existing Moment Inspector pause/resume
  behavior remains its own separate interaction.
- Unmapped turning points say No highlight mapped for this moment. There is
  no approximate seek to unrelated footage.
- The former Navigate preview label now says Mark moment, making it clear that
  marking a card and playing a highlight are different actions. Actual replay
  seeking remains deferred.

## Local serving

Backend route `/api/media/highlights/1529297.mp4` serves the configured file
with byte-range support, enabling timestamp seeks without loading the entire
321 MB file. Missing media returns 404 and the player shows a usable error.

Default file: repository-root `RCB VS MI Match - 54 Highlights IPL 2026 Bengaluru vs Mumbai Cri.mp4`.
Set `HIGHLIGHTS_VIDEO_PATH` to override. The original file is used in place,
not copied. It is ignored by Git and Vercel; a remote deployment must explicitly
provide a media file or hosting arrangement before this local-demo feature works.

## Manual acceptance

1. Open RCB–MI, build full catch-up at its 18-over entry. If a selected moment
   has a mapping, click Watch highlight. If selection differs, inspect the
   timeline's over 18, sixth delivery (Krunal's dismissal).
2. Expected Krunal clip: 11:39–12:05; player title says dismissed for 73.
3. Expected Jitesh clip: 10:22–10:44; Tim David: 10:47–11:09.
4. At the finish, inspect B Kumar's six (recorded over 20, delivery ordinal 8):
   expect 13:04–13:21. Final delivery: 13:29–14:06, including the review.
5. Observe that the replay position and saved checkpoint do not jump to the
   highlighted delivery. If playback was running it may continue independently;
   pause it before comparison if you want a stationary score.
6. Replay the clip, close it and reopen another mapped event. Native controls
   should work; closing the clip should restore focus to its opener.
7. Report clips that start too late or end too early using event title plus
   desired start/end time. These bounds can be tuned without changing match data.

## Verification

Frontend build passed. Two focused backend tests passed: every mapping identity
matches the recorded deliveries; HTTP range and missing-file behavior were
verified with synthetic bytes (the actual video was not read). Clip lookup
checks passed for match isolation, event-index lookup, inspector coordinates
and whole-over override. Visual timing remains the user's manual check.
