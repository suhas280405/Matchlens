# MatchLens — Frontend explorations

Two local prototypes for a redesigned MatchLens: an AI cricket companion that lives inside the streaming experience instead of beside it.

Open **[`index.html`](index.html)** for the review page, or open either prototype directly.

| | |
| :-- | :-- |
| **01 · The Lower Third** | [`01-lower-third.html`](01-lower-third.html) — broadcast-native, fixed player, overlay companion |
| **02 · The Focus Room** | [`02-focus-room.html`](02-focus-room.html) — cinematic, PiP match monitor, reading canvas |

No build step, no backend, no dependencies. The prototypes reference the existing licensed clip at `../frontend/public/broadcast/cricket-action.webm`; serving the **repository root** is the most reliable way to view them:

```bash
python -m http.server 4321 --bind 127.0.0.1
# http://127.0.0.1:4321/designs/index.html
```

The floating **demo bar** (bottom-left) drives every state: Watch / Insight / Catch-up / Analysis or Detail / Deep dive, plus Fullscreen, Phone and Landscape windows. On a phone-width window it collapses to a small ◈ button. `C` toggles the companion, `F` toggles fullscreen, `Esc` backs out.

---

## The shared scenario

One internally consistent match, used by both concepts:

- **IPL 2026, Qualifier 1 — CSK v GT, Chennai.** GT 212/5 (20).
- **CSK 163/4 after 15.2**, chasing 213. **Need 50 off 28.** RRR 10.71, CRR 10.63.
- **Dube 26\* (16), Curran 4\* (2).** Rashid Khan 3.2–0–27–2, four balls left in the over.
- The turn: **13.4, Gaikwad stumped for 71** — 145/4, 68 needed off 38.
- Since the wicket: 18 off 10 balls. The catch-up checkpoint is **12.0**.

Everything is mock data, the feed is explicitly labelled **simulated**, and the replay is labelled **simulated replay**. The video is atmosphere, not a frame-accurate reconstruction.

---

## 01 · The Lower Third

**Interaction model:** context behaves like broadcast graphics. The player's geometry never changes.

- **Default:** full player, score bug, transport, and one ticker line under the video. The ticker is the only companion presence.
- **Open:** a lower third rises above the transport, over the bottom of the frame. It covers about a third of the stage, and recedes after 26 seconds unless **Keep open** is pinned.
- **Catch-up:** three chapters inside the same lower third. The video stays exactly where it is.
- **Depth:** a temporary **analysis board** over the dimmed player — matchup, historical twins, momentum — with one clear return.
- **Return:** `Esc`, the close control, or the auto-recede. Nothing has moved, so nothing needs restoring.
- **Fullscreen:** the same lower third, anchored above the transport inside the fullscreen player.
- **Mobile portrait:** the lower third becomes a bottom sheet that starts below the video, so the picture is never covered. **Landscape:** it becomes a right-side inset sheet over the full-bleed video.
- **Benefit:** the least disruptive model. The broadcast is never resized or recomposed.
- **Tradeoff:** less room for depth, and the open lower third does cover the bottom of the action. Depth eventually needs a takeover.

**Signature details to try:** the 26-second recede line at the bottom of the panel; pinning; the chapter replay chips; the `15.2` replay state; the analysis board's "not a forecast" caveat.

---

## 02 · The Focus Room

**Interaction model:** watching is full-bleed; reading is a deliberate mode where the live match docks into a monitor.

- **Default:** full-bleed video, score, transport, and one small invitation pill. No ticker, sidebar or badge clutter.
- **Open:** the player animates into a PiP monitor in the top-right and a reading canvas fades in. The match keeps playing in the monitor the entire time.
- **Catch-up:** a vertical story with a 12.0 checkpoint, three beats, and the 13.4 turning point. The monitor stays visible.
- **Depth:** "Go deeper" opens an editorial section with head-to-head, form, similar finishes and momentum. No new surface.
- **Moment:** inspecting 13.4 opens a panel with a pitch diagram and the consequence of the ball. **Replay** takes over the monitor with a persistent `SIMULATED REPLAY` badge; **Return to live** restores it.
- **Return:** "Back to match" expands the monitor back to full-bleed in one transition.
- **Fullscreen:** the room and monitor persist; the story fills the screen. **Mobile portrait:** monitor under the header, story below. **Landscape:** monitor left, story right.
- **Benefit:** the most coherent product. Context has room to be editorial and the match never leaves the screen.
- **Tradeoff:** opening context recomposes the screen, so it reads as a mode; it depends on the monitor staying legible at small sizes.

**Signature details to try:** the watch → room transition (watch the player morph); the PiP replay state; switching story tabs; scrolling while the monitor stays put.

---

## Recommendation

**Build 02 (Focus Room) and borrow 01's ticker for the invitation.** The Focus Room has a genuinely empty default state, gives depth a natural home, and keeps the live match visible while the viewer reads — the closest thing to "streaming with intelligence built in" rather than a stats product with a video attached.

01 is the safer constraint. If the requirement is literally *"the player must never move or resize,"* it wins, but it trades reading room and covers the action when open.

The hybrid worth testing: Focus Room structure, plus a single-line ambient ticker from 01 instead of the floating pill. Discovery stays high without adding a permanent surface.

**Considered, not built — 03 · The Second Screen.** The broadcast stays pristine and the companion lives on the phone, paired to the player. The least intrusive idea, but it needs a pairing flow, a second device in the demo, and cannot be reviewed in one browser window.

---

## Files

```
designs/
  index.html              review page: concepts, comparison, recommendation
  01-lower-third.html     prototype 01 markup
  01-lower-third.css
  01-lower-third.js
  02-focus-room.html      prototype 02 markup
  02-focus-room.css
  02-focus-room.js
  README.md               this file
```

Existing frontend code is untouched. These are standalone pages, intentionally not wired to `frontend/src` or the FastAPI backend.

## Not verified

- No production browser matrix; the prototypes were checked in Chromium only.
- Contrast, focus order and screen-reader behaviour were designed for but not audited.
- The video is a demo clip; the score, stories and match data are invented and consistent only within each page.
