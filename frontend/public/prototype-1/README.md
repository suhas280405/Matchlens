# MatchLens — On Cue static prototype

Standalone HTML, CSS and JavaScript frontend based on Canva Prototype 1. No application backend, API keys or installation required. The simulator uses a local snapshot of the CSK chase from the project's `1370353.json` sample match. The independent cricket footage is illustrative, not synchronized to the score.

From the repository root:

```powershell
python -m http.server 5183 --bind 127.0.0.1 --directory frontend/public
```

Open http://127.0.0.1:5183/prototype-1/. It is also available at `/prototype-1/` through the existing frontend Vite server and is copied into its production build as a public asset.

- Lens opens the companion; `L` toggles it and Escape closes it.
- Catch-up, moment explanation and deeper context are interactive local views.
- “Preview a match insight” previews the invitation state. No unsolicited timed popup.
- The refinement uses the selected Glacier palette and modern typography.
- Desktop uses a viewport-filling workspace with a compact header and 12px gutters. The separate scoreboard strip is removed; simulator controls and delivery balls sit directly beneath the video transport and remain on screen with the video and Lens.
- Tablet and mobile place the companion below the player. Desktop opens the companion beside the player in a separate column. It never covers the footage.
- Playback, mute, seek and browser fullscreen use the native local video element.
- The separate simulator mirrors the application's Play/Pause, Next ball, Over 15 jump, 1×/2×/5× speed and reset controls. It starts at 14.0 overs; reset returns to the start of the chase. It never pauses or seeks the footage.
- All six legal-ball positions are visible, with extras shown as additional deliveries. Delivered balls open recorded context in Lens. Lens scores, target, remaining balls and summaries update together; the rain-shortened target is 171 in 15 overs.
- `demo-data.js` contains only the local delivery fixture. This is a static preview, not a backend integration; live catch-up/AI responses are not connected.
- Outfit loads from Google Fonts for the optional geometric treatment; a sans-serif fallback works offline.
- Video attribution and license links appear on the page; full source details are in `../broadcast/CREDITS.md`.
- See `REFINEMENT-NOTES.md` for the implemented refinements and remaining integration checks.
