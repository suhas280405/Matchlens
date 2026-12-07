# Prototype 1 refinement checklist

Keep the approved Glacier palette, broadcast-first screen and separate Lens column. On small screens Lens remains below the footage. No backend or main application changes are part of this pass.

## Implemented

- **Missing simulator:** mirror the existing application's Play/Pause, Next ball, Over 15, speed and reset controls below the player.
- **Delivery visibility:** show six legal-ball positions, retain extra deliveries, distinguish pending balls, boundaries and wickets, and allow delivered balls to open context in Lens.
- **Data consistency:** use the project's recorded CSK–GT chase locally. Scores, legal-ball counts, revised target and contextual explanations derive from the same deliveries. Stop at the recorded result.
- **One-screen desktop workspace:** remove the separate team/score/target strip. Put the simulator directly beneath video playback controls inside the player column. Use the viewport height, 12px outer gutters and a 44px header, with Lens alongside the entire player column. Video scales within the remaining space without cropping. The page needs no scrolling at the verified 1366×768, 1280×720 and 1024×600 viewports; longer Lens content scrolls inside its own panel.
- **Typography:** use a reliable system sans stack, stronger score and heading weights, brighter secondary text within the existing palette, and readable 14px companion body copy.
- **Small screens:** retain the natural video aspect ratio, place simulation speeds on a separate row, preserve six ball positions and comfortable control targets. Lens remains below the player.
- **Interaction continuity:** ball inspection does not seek or pause footage. Ordinary Lens opening remains beside the video on desktop. Inspection stays on the selected delivery as the simulator advances; current chase analysis remains available separately.

## Remaining checks for backend integration

- Replace local simulator handlers with the existing simulation API and incoming match-state updates, retaining these controls and layout.
- Use backend catch-up and moment explanations in place of the local factual summaries. Verify loading, errors and stale data with actual responses.
- Connect the actual media synchronization model. The current footage is explicitly independent; do not imply it represents the selected delivery.
- Check real match and player-name lengths, unusual extra-delivery overs, rain revisions, all-out and tied outcomes against backend fixtures.

These are integration and validation tasks, not proposed changes to the approved product interaction.
