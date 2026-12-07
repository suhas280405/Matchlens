# Theme

React 19, Vite, custom CSS and lucide-react. Background #070a10, cards #0c131e, border #1c2635, sky #38bdf8, gold #f5b942, text #f1f5f9, muted #a3b0c2. Outfit headings, Plus Jakarta Sans body. Radii 4, 6, 8, 12, 9999px. Breakpoints 1280, 1080, 960, 640, 390px.

## index.css
```css
@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

:root {
  --bg-primary: #070a10;
  --bg-secondary: #0a1018;
  --bg-card: #0c131e;
  --bg-card-hover: #111a27;
  --bg-inset: #090e16;
  --border-color: #1c2635;
  --border-highlight: #2b394d;

  --accent: #38bdf8;
  --accent-soft: rgba(56, 189, 248, 0.12);
  --accent-gold: #f5b942;
  --accent-cyan: #06b6d4;
  --accent-sky: #38bdf8;
  --accent-green: #34d399;
  --accent-red: #f87171;
  --accent-purple: #8b5cf6;

  --text-main: #f1f5f9;
  --text-muted: #a3b0c2;
  --text-dim: #6b7a90;

  --radius-xs: 4px;
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-full: 9999px;

  --font-heading: 'Outfit', sans-serif;
  --font-body: 'Plus Jakarta Sans', sans-serif;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html,
body,
#root {
  min-height: 100%;
}

body {
  background-color: var(--bg-primary);
  color: var(--text-main);
  font-family: var(--font-body);
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
  background-image: linear-gradient(180deg, #0a1019 0, var(--bg-primary) 340px);
  background-repeat: no-repeat;
}

button {
  font-family: inherit;
  cursor: pointer;
  border: none;
  background: none;
  color: inherit;
  transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
}

button:disabled {
  cursor: default;
  opacity: 0.6;
}

button:focus-visible,
select:focus-visible {
  outline: 2px solid rgba(56, 189, 248, 0.65);
  outline-offset: 2px;
}

select {
  font-family: inherit;
}

::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.14);
  border-radius: var(--radius-full);
}
::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.24);
}

/* ---------- Shell ---------- */

.broadcast-shell {
  max-width: 1680px;
  margin: 0 auto;
  padding: 14px 18px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.broadcast-main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 404px;
  gap: 14px;
  align-items: start;
  transition: grid-template-columns 0.22s ease;
}

.broadcast-main.companion-is-collapsed {
  grid-template-columns: minmax(0, 1fr) 44px;
}

.stage-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

/* ---------- Broadcast bar ---------- */

.broadcast-bar {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 56px;
  padding: 0 16px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.brand-icon {
  color: var(--accent);
  flex-shrink: 0;
}

.brand-wordmark {
  font-family: var(--font-heading);
  font-size: 1.14rem;
  font-weight: 700;
  letter-spacing: -0.025em;
  color: var(--text-main);
}

.brand-tag {
  display: none;
}

.bar-divider {
  width: 1px;
  height: 22px;
  background: var(--border-color);
  flex-shrink: 0;
}

.match-ident {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.match-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.match-stage {
  font-size: 0.58rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #fbbf24;
  border: 1px solid rgba(245, 158, 11, 0.28);
  padding: 0.05rem 0.3rem;
  border-radius: var(--radius-xs);
}

.match-meta {
  font-size: 0.72rem;
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.live-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.63rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #f87171;
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.28);
  padding: 0.25rem 0.55rem;
  border-radius: var(--radius-full);
  white-space: nowrap;
}

.pulse-dot {
  width: 6px;
  height: 6px;
  background-color: #ef4444;
  border-radius: 50%;
  animation: pulse 1.6s infinite;
  flex-shrink: 0;
}

@keyframes pulse {
  0% { transform: scale(0.9); opacity: 0.65; }
  50% { transform: scale(1.35); opacity: 1; }
  100% { transform: scale(0.9); opacity: 0.65; }
}

.bar-spacer {
  flex: 1;
}

.bar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.match-select-label {
  font-size: 0.62rem;
  font-weight: 600;
  color: var(--text-dim);
}

.match-select {
  appearance: none;
  background-color: var(--bg-inset);
  background-image: linear-gradient(45deg, transparent 50%, var(--text-dim) 50%),
    linear-gradient(135deg, var(--text-dim) 50%, transparent 50%);
  background-position: calc(100% - 14px) 50%, calc(100% - 10px) 50%;
  background-size: 4px 4px, 4px 4px;
  background-repeat: no-repeat;
  border: 1px solid var(--border-color);
  color: var(--text-muted);
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.42rem 1.7rem 0.42rem 0.65rem;
  border-radius: var(--radius-sm);
  max-width: 196px;
  cursor: pointer;
}

.match-select:hover {
  border-color: var(--border-highlight);
  color: var(--text-main);
}

.match-select option {
  background: #0e1420;
  color: var(--text-main);
}

/* ---------- Video stage ---------- */

.video-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: calc(100vh - 248px);
  min-height: 300px;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: #04060a;
  border: 1px solid var(--border-color);
  box-shadow: 0 14px 40px -26px rgba(0, 0, 0, 0.9);
  isolation: isolate;
  cursor: pointer;
}

.video-frame:focus-visible {
  outline: 2px solid rgba(56, 189, 248, 0.7);
  outline-offset: 2px;
}

.broadcast-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  filter: brightness(0.9) saturate(1.03);
}

.broadcast-video.is-hidden {
  display: none;
}

.youtube-host {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: #000;
}

.youtube-host iframe {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
}

.youtube-host[data-status='error'] {
  display: none;
}

.stage-click-catcher {
  position: absolute;
  inset: 0;
  z-index: 1;
  cursor: pointer;
}

.stage-scrim {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(180deg, rgba(2, 5, 10, 0.55) 0%, transparent 22%),
    linear-gradient(0deg, rgba(2, 5, 10, 0.72) 0%, transparent 42%);
  z-index: 1;
}

.stage-top {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  z-index: 2;
  pointer-events: none;
}

.stage-badges {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stage-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0.25rem 0.55rem;
  border-radius: var(--radius-full);
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(226, 232, 240, 0.92);
  background: rgba(4, 8, 14, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.14);
  backdrop-filter: blur(6px);
}

.stage-chip.live {
  color: #fca5a5;
  border-color: rgba(239, 68, 68, 0.35);
}

.stage-credit {
  font-size: 0.6rem;
  color: rgba(203, 213, 225, 0.58);
  letter-spacing: 0.02em;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
}

/* Standby slate when no video asset can play */

.standby-slate {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(ellipse at 50% 68%, rgba(16, 185, 129, 0.2) 0%, transparent 46%),
    radial-gradient(circle at 20% 10%, rgba(6, 182, 212, 0.16) 0%, transparent 42%),
    linear-gradient(160deg, #071018 0%, #0a1420 45%, #060a10 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.standby-slate::before {
  content: '';
  position: absolute;
  width: 74%;
  height: 46%;
  bottom: 12%;
  border-radius: 50%;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: radial-gradient(ellipse at 50% 40%, rgba(16, 185, 129, 0.12), rgba(6, 182, 212, 0.03) 60%, transparent 72%);
  transform: perspective(700px) rotateX(62deg);
}

.standby-center {
  position: relative;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  opacity: 0.85;
}

.standby-title {
  font-family: var(--font-heading);
  font-size: 1.4rem;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: rgba(226, 232, 240, 0.9);
}

.standby-sub {
  font-size: 0.68rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(148, 163, 184, 0.75);
}

.stage-paused {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0.46rem 0.85rem;
  border-radius: var(--radius-full);
  background: rgba(4, 8, 14, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(6px);
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: rgba(226, 232, 240, 0.95);
  pointer-events: none;
}

/* ---------- Score bug ---------- */

.score-bug {
  position: absolute;
  left: 16px;
  bottom: 14px;
  z-index: 2;
  min-width: 356px;
  max-width: min(470px, 68%);
  padding: 11px 14px 12px;
  border-radius: var(--radius-md);
  background: rgba(5, 9, 16, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-left: 2px solid var(--accent);
  backdrop-filter: blur(10px);
  box-shadow: 0 12px 30px -14px rgba(0, 0, 0, 0.95);
}

.bug-top {
  display: flex;
  align-items: baseline;
  gap: 9px;
  flex-wrap: wrap;
}

.bug-team {
  font-family: var(--font-heading);
  font-size: 0.95rem;
  font-weight: 800;
  letter-spacing: 0.03em;
  color: #e2e8f0;
}

.bug-score {
  font-family: var(--font-heading);
  font-size: 1.6rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #f8fafc;
  line-height: 1;
}

.bug-overs {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--text-muted);
}

.bug-eq {
  margin-top: 5px;
  font-size: 0.76rem;
  font-weight: 700;
  color: #fbbf24;
  letter-spacing: 0.01em;
}

.bug-eq .crr {
  color: #34d399;
}

.bug-eq .rrr {
  color: #fbbf24;
}

.bug-result {
  margin-top: 6px;
  font-size: 0.62rem;
  font-weight: 800;
  letter-spacing: 0.03em;
  color: #fbbf24;
}

.bug-win {
  margin-top: 9px;
}

.bug-win-labels {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 4px;
  font-size: 0.6rem;
  font-weight: 600;
  color: var(--text-dim);
  white-space: nowrap;
}

.bug-win-labels strong {
  font-weight: 800;
  color: #e2e8f0;
}

.bug-win-side.right {
  text-align: right;
}

.bug-win-track {
  display: flex;
  width: 100%;
  height: 4px;
  border-radius: 2px;
  background: #263241;
  overflow: hidden;
}

.bug-win-fill {
  display: block;
  height: 100%;
  transition: width 0.5s ease;
}

.bug-win-fill.bat {
  background: var(--accent);
}

.bug-win-fill.bowl {
  background: #475569;
}

.bug-balls {
  margin-top: 9px;
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.bug-balls-label {
  margin-right: 2px;
  font-size: 0.6rem;
  font-weight: 600;
  color: var(--text-dim);
}

/* ---------- Transport ---------- */

.transport {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 7px;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  flex-wrap: wrap;
}

.transport-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 32px;
  padding: 0.4rem 0.66rem;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-muted);
  font-size: 0.72rem;
  font-weight: 600;
}

.transport-btn:hover {
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-main);
}

.transport-btn:active {
  transform: translateY(1px);
}

.transport-primary {
  background: var(--accent-soft);
  color: #7dd3fc;
  min-width: 82px;
  justify-content: center;
}

.transport-primary:hover {
  background: rgba(56, 189, 248, 0.2);
  color: #bae6fd;
}

.transport-primary.is-pause {
  background: rgba(148, 163, 184, 0.12);
  color: #e2e8f0;
}

.transport-jump {
  color: #fbbf24;
  background: rgba(245, 158, 11, 0.09);
}

.transport-jump:hover {
  background: rgba(245, 158, 11, 0.16);
  color: #fcd34d;
}

.speed-group {
  display: flex;
  padding: 2px;
  gap: 2px;
  border-radius: var(--radius-sm);
  background: var(--bg-inset);
  border: 1px solid var(--border-color);
}

.speed-pill {
  min-width: 30px;
  min-height: 26px;
  padding: 0.24rem 0.4rem;
  border-radius: var(--radius-xs);
  font-size: 0.68rem;
  font-weight: 700;
  color: var(--text-dim);
}

.speed-pill:hover {
  color: var(--text-muted);
  background: rgba(255, 255, 255, 0.04);
}

.speed-pill.active {
  background: #1a2534;
  color: var(--text-main);
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.28);
}

.transport-divider {
  width: 1px;
  height: 20px;
  background: var(--border-color);
  margin: 0 2px;
}

.transport-meta {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 0.64rem;
  color: var(--text-dim);
  letter-spacing: 0.01em;
  white-space: nowrap;
}

.transport-meta .sync-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #34d399;
  display: inline-block;
}

.transport-meta .sync-dot.offset {
  background: #fbbf24;
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.4rem;
  border-radius: var(--radius-sm);
  color: var(--text-dim);
  background: rgba(255, 255, 255, 0.04);
}

.icon-btn:hover {
  color: var(--text-main);
  background: rgba(255, 255, 255, 0.08);
}

/* ---------- Timeline strip ---------- */

.timeline-strip {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 9px 12px 8px;
  min-height: 74px;
}

.timeline-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 7px;
}

.timeline-title {
  font-size: 0.65rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.timeline-hint {
  font-size: 0.64rem;
  color: var(--text-dim);
}

.timeline-innings {
  margin-left: auto;
  font-size: 0.64rem;
  font-weight: 700;
  color: #7dd3fc;
  letter-spacing: 0.04em;
}

.timeline-overs {
  display: flex;
  gap: 7px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
  -ms-overflow-style: none;
  -webkit-mask-image: linear-gradient(to right, transparent 0, #000 10px, #000 calc(100% - 10px), transparent 100%);
  mask-image: linear-gradient(to right, transparent 0, #000 10px, #000 calc(100% - 10px), transparent 100%);
}

.timeline-overs::-webkit-scrollbar {
  display: none;
}

.timeline-over {
  flex: 0 0 auto;
  min-width: 122px;
  padding: 5px 7px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: rgba(255, 255, 255, 0.02);
}

.timeline-over.current {
  background: rgba(56, 189, 248, 0.06);
  border-color: rgba(56, 189, 248, 0.24);
}

.timeline-over-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 4px;
}

.timeline-over-label {
  font-size: 0.66rem;
  font-weight: 700;
  color: var(--text-muted);
}

.timeline-over.current .timeline-over-label {
  color: #7dd3fc;
}

.timeline-over-runs {
  font-size: 0.65rem;
  font-weight: 600;
  color: var(--text-dim);
}

.timeline-over-runs.has-wicket {
  color: #f87171;
}

.timeline-balls {
  display: flex;
  gap: 3px;
  flex-wrap: wrap;
}

.timeline-empty {
  font-size: 0.72rem;
  color: var(--text-dim);
  padding: 10px 2px;
}

/* ---------- Ball chips ---------- */

.ball-chip {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.78rem;
  font-weight: 700;
  transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
  user-select: none;
  flex-shrink: 0;
}

.ball-chip:hover {
  transform: scale(1.07);
  z-index: 2;
}

.ball-chip.small {
  width: 24px;
  height: 24px;
  font-size: 0.64rem;
}

.ball-chip:active {
  transform: scale(0.97);
}

.ball-dot {
  background: rgba(255, 255, 255, 0.055);
  color: var(--text-dim);
}

.ball-run {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-main);
}

.ball-four {
  background: rgba(56, 189, 248, 0.14);
  color: #7dd3fc;
  border: 1px solid rgba(56, 189, 248, 0.55);
}

.ball-six {
  background: rgba(245, 158, 11, 0.14);
  color: #fbbf24;
  border: 1px solid rgba(245, 158, 11, 0.55);
}

.ball-wicket {
  background: rgba(239, 68, 68, 0.16);
  color: #fca5a5;
  border: 1px solid rgba(239, 68, 68, 0.65);
  font-weight: 800;
}

.ball-extra {
  background: rgba(139, 92, 246, 0.22);
  color: #c084fc;
  border: 1px solid rgba(139, 92, 246, 0.75);
  font-size: 0.7rem;
}

/* ---------- Companion panel ---------- */

.companion {
  position: sticky;
  top: 12px;
  max-height: calc(100vh - 88px);
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-lg);
  overflow: hidden;
  box-shadow: 0 16px 44px -30px rgba(0, 0, 0, 0.95);
}

.companion-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding: 13px 14px 11px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}

.companion-title {
  font-family: var(--font-heading);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #dbe4ef;
  display: flex;
  align-items: center;
  gap: 6px;
}

.companion-title .dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent);
}

.companion-sub {
  margin-top: 3px;
  font-size: 0.7rem;
  color: var(--text-dim);
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.companion-collapse {
  padding: 0.35rem;
  border-radius: var(--radius-sm);
  color: var(--text-dim);
  flex-shrink: 0;
}

.companion-collapse:hover {
  color: var(--text-main);
  background: rgba(255, 255, 255, 0.05);
}

.mode-switch {
  display: flex;
  gap: 2px;
  margin: 10px 14px 4px;
  padding: 3px;
  border-radius: var(--radius-md);
  background: var(--bg-inset);
  border: 1px solid var(--border-color);
  flex-shrink: 0;
}

.mode-switch button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 30px;
  flex: 1;
  padding: 0.32rem 0.5rem;
  border-radius: var(--radius-sm);
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--text-dim);
  letter-spacing: 0.01em;
}

.mode-switch button svg {
  opacity: 0.8;
}

.mode-switch button:hover {
  color: var(--text-muted);
  background: rgba(255, 255, 255, 0.03);
}

.mode-switch button.active {
  color: #f8fafc;
  background: #172130;
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.32);
}

.mode-switch button.active svg {
  color: var(--accent);
  opacity: 1;
}

.companion-body {
  padding: 12px 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

/* Collapsed rail */

.companion.collapsed {
  align-items: center;
  background: linear-gradient(180deg, rgba(15, 21, 33, 0.95), rgba(10, 15, 24, 0.95));
}

.companion-tab {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 12px;
  padding: 14px 0;
  color: var(--text-muted);
}

.companion-tab:hover {
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-main);
}

.companion-tab-score {
  writing-mode: vertical-rl;
  font-family: var(--font-heading);
  font-size: 0.82rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #e2e8f0;
}

.companion-tab-overs {
  writing-mode: vertical-rl;
  font-size: 0.6rem;
  letter-spacing: 0.1em;
  color: var(--text-dim);
}

/* ---------- Section primitives ---------- */

.section {
  background: var(--bg-inset);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 11px 12px;
}

.section-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}

.section-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.65rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.section-label.accent {
  color: #7dd3fc;
}

.section-label.gold {
  color: #fbbf24;
}

.section-action {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  font-size: 0.64rem;
  font-weight: 600;
  color: #7dd3fc;
  padding: 0.16rem 0.34rem;
  border-radius: var(--radius-xs);
}

.section-action:hover {
  background: rgba(56, 189, 248, 0.1);
  color: #bae6fd;
}

.section-action:disabled {
  opacity: 0.55;
  cursor: default;
}

.catchup-headline {
  font-family: var(--font-heading);
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.35;
  color: #f1f5f9;
  letter-spacing: -0.015em;
}

.catchup-story {
  margin-top: 6px;
  font-size: 0.78rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.catchup-story.clamped {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.story-toggle {
  margin-top: 4px;
  font-size: 0.68rem;
  font-weight: 600;
  color: #7dd3fc;
}

.turning-line {
  margin-top: 7px;
  display: flex;
  gap: 6px;
  align-items: flex-start;
  font-size: 0.72rem;
  line-height: 1.45;
  color: var(--text-muted);
}

.turning-line .turning-label {
  color: #fbbf24;
  font-weight: 700;
  white-space: nowrap;
}

.insight-card {
  background: #101720;
  border: 1px solid #26313f;
  border-left: 2px solid rgba(245, 158, 11, 0.8);
  border-radius: var(--radius-md);
  padding: 10px 12px;
  animation: insightIn 0.2s ease;
}

@keyframes insightIn {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: none; }
}

.insight-tag {
  font-size: 0.56rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #fbbf24;
}

.insight-title {
  margin-top: 2px;
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1.35;
  color: #f8fafc;
}

.insight-note {
  margin-top: 3px;
  font-size: 0.68rem;
  line-height: 1.45;
  color: var(--text-muted);
}

.pulse-summary {
  margin-left: auto;
  font-size: 0.66rem;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}

.pulse-bars {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  height: 68px;
  padding: 2px 0 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
}

.pulse-bar-col {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
}

.pulse-bar-value {
  font-size: 0.64rem;
  font-weight: 700;
  color: var(--text-muted);
}

.pulse-bar-value.wicket {
  color: #f87171;
}

.pulse-bar-value.high {
  color: #fbbf24;
}

.pulse-bar {
  width: 100%;
  max-width: 30px;
  border-radius: 2px 2px 0 0;
  min-height: 4px;
  background: #0e7490;
  transition: height 0.3s ease, filter 0.15s ease;
}

.pulse-bar-col:hover .pulse-bar {
  filter: brightness(1.35);
}

.pulse-track {
  width: 100%;
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.pulse-bar.wicket {
  background: #b91c1c;
}

.pulse-bar.high {
  background: #b45309;
}

.pulse-over-label {
  font-size: 0.6rem;
  color: var(--text-dim);
}

.phase-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin-top: 8px;
}

.phase-cell {
  padding: 6px 7px;
  text-align: left;
  border-radius: var(--radius-xs);
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid var(--border-color);
}

.phase-cell.pp { border-left: 2px solid #38bdf8; }
.phase-cell.mid { border-left: 2px solid #fbbf24; }
.phase-cell.death { border-left: 2px solid #f87171; }

.phase-name {
  display: block;
  font-size: 0.56rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  color: var(--text-dim);
}

.phase-value {
  display: block;
  margin-top: 1px;
  font-size: 0.8rem;
  font-weight: 700;
  color: #e2e8f0;
}

.over-balls {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 2px;
}

.mini-empty {
  font-size: 0.68rem;
  color: var(--text-dim);
  padding: 4px 0;
}

/* ---------- Analyst accordion ---------- */

.analyst-summary {
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--bg-inset);
  border: 1px solid var(--border-color);
}

.analyst-summary-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.analyst-summary .value {
  font-family: var(--font-heading);
  font-size: 1.22rem;
  font-weight: 800;
  color: #fbbf24;
  line-height: 1;
  letter-spacing: -0.02em;
}

.analyst-summary .label {
  font-size: 0.65rem;
  font-weight: 600;
  color: var(--text-muted);
}

.analyst-summary-track {
  height: 3px;
  margin-top: 8px;
  border-radius: 2px;
  background: #263241;
  overflow: hidden;
}

.analyst-summary-track span {
  display: block;
  height: 100%;
  background: #b45309;
}

.analyst-summary-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  font-size: 0.6rem;
  color: var(--text-dim);
}

.analyst-summary-note {
  margin-top: 6px;
  font-size: 0.58rem;
  line-height: 1.35;
  color: var(--text-muted);
}

/* ---------- Connection banner ---------- */

.connection-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 9px 14px;
  border-radius: var(--radius-md);
  border: 1px solid #7f1d1d;
  background: #2a1414;
  color: #fecaca;
  font-size: 0.7rem;
}

.connection-banner-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.connection-banner-text strong {
  color: #fee2e2;
  font-size: 0.68rem;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.connection-retry {
  flex: none;
  padding: 5px 13px;
  border-radius: var(--radius-full);
  border: 1px solid #fca5a5;
  background: transparent;
  color: #fee2e2;
  font-size: 0.66rem;
  font-weight: 700;
  cursor: pointer;
}

.connection-retry:hover:not(:disabled) {
  background: rgba(252, 165, 165, 0.14);
}

.accordion {
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  background: var(--bg-inset);
  overflow: hidden;
}

.accordion + .accordion {
  margin-top: 0;
}

.accordion-head {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px 12px;
  text-align: left;
}

.accordion-head:hover {
  background: rgba(255, 255, 255, 0.025);
}

.accordion-head[aria-expanded='true'] {
  background: rgba(56, 189, 248, 0.035);
}

.accordion-head:active {
  transform: translateY(1px);
}

.accordion-title {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--text-main);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.accordion-title svg {
  color: var(--text-dim);
  flex-shrink: 0;
}

.accordion-sub {
  margin-left: auto;
  font-size: 0.64rem;
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 56%;
}

.accordion-body {
  padding: 0 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.twin-row {
  padding: 8px 9px;
  border-radius: var(--radius-xs);
  background: rgba(255, 255, 255, 0.018);
  border-left: 2px solid rgba(248, 113, 113, 0.55);
}

.twin-row.won {
  border-left-color: rgba(52, 211, 153, 0.7);
}

.twin-row-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.twin-teams {
  font-size: 0.7rem;
  font-weight: 700;
  color: #e2e8f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.twin-season {
  font-size: 0.62rem;
  color: var(--text-dim);
  flex-shrink: 0;
}

.twin-result {
  margin-left: auto;
  font-size: 0.58rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: #fca5a5;
  flex-shrink: 0;
}

.twin-row.won .twin-result {
  color: #6ee7b7;
}

.twin-situation {
  margin-top: 3px;
  font-size: 0.66rem;
  color: var(--text-muted);
}

.closest-tag {
  font-size: 0.54rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: #fbbf24;
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: 3px;
  padding: 0.03rem 0.22rem;
  flex-shrink: 0;
}

.metric-caption {
  font-size: 0.58rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-dim);
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
}

.metric {
  padding: 7px 4px;
  text-align: center;
  border-radius: var(--radius-xs);
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid var(--border-color);
}

.metric-label {
  display: block;
  font-size: 0.54rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--text-dim);
}

.metric-value {
  display: block;
  margin-top: 2px;
  font-size: 0.8rem;
  font-weight: 700;
  color: #e2e8f0;
}

.metric-value.danger { color: #f87171; }
.metric-value.good { color: #34d399; }
.metric-value.info { color: #7dd3fc; }

.matchup-title {
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--text-muted);
  margin-bottom: 5px;
}

.matchup-title strong {
  color: #7dd3fc;
}

.matchup-title .bowler {
  color: #fbbf24;
}

.matchup-empty {
  font-size: 0.66rem;
  color: var(--text-dim);
  line-height: 1.45;
  padding: 5px 0;
}

.player-tabs {
  display: flex;
  gap: 3px;
  margin-bottom: 6px;
}

.player-tab {
  flex: 1;
  min-height: 26px;
  padding: 4px 3px;
  border-radius: var(--radius-xs);
  font-size: 0.62rem;
  font-weight: 600;
  color: var(--text-dim);
  background: rgba(255, 255, 255, 0.025);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.player-tab:hover {
  color: var(--text-muted);
}

.player-tab.active {
  background: var(--accent-soft);
  color: #bae6fd;
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.26);
}

.player-name {
  font-size: 0.74rem;
  font-weight: 700;
  color: #e2e8f0;
  margin-bottom: 4px;
}

.pivot-row {
  display: flex;
  gap: 7px;
  align-items: flex-start;
  padding: 6px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.045);
}

.pivot-row:last-child {
  border-bottom: none;
}

.pivot-over {
  font-size: 0.62rem;
  font-weight: 700;
  color: var(--text-dim);
  white-space: nowrap;
  padding-top: 1px;
}

.pivot-text {
  font-size: 0.7rem;
  line-height: 1.45;
  color: var(--text-muted);
}

/* ---------- Moment drawer ---------- */

.moment-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: rgba(3, 6, 11, 0.35);
  display: flex;
  justify-content: flex-end;
  animation: fadeIn 0.18s ease;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

.moment-drawer {
  width: 420px;
  max-width: 92vw;
  height: 100%;
  background: var(--bg-card);
  border-left: 1px solid var(--border-highlight);
  box-shadow: -18px 0 50px rgba(0, 0, 0, 0.7);
  padding: 16px 18px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  animation: drawerIn 0.2s ease;
}

@keyframes drawerIn {
  from { transform: translateX(16px); opacity: 0.6; }
  to { transform: none; opacity: 1; }
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 11px;
  border-bottom: 1px solid var(--border-color);
}

.drawer-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0.24rem 0.55rem;
  border-radius: var(--radius-full);
  font-size: 0.58rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: #7dd3fc;
  background: rgba(6, 182, 212, 0.12);
  border: 1px solid rgba(6, 182, 212, 0.26);
}

.drawer-identity {
  padding: 11px;
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.drawer-over {
  font-family: var(--font-heading);
  font-size: 1.2rem;
  font-weight: 800;
}

.drawer-matchup {
  font-size: 0.76rem;
  color: var(--text-muted);
  line-height: 1.45;
}

.drawer-matchup strong {
  color: #e2e8f0;
}

.drawer-block {
  padding: 9px 10px;
  border-radius: var(--radius-sm);
  line-height: 1.5;
}

.drawer-block.tactical {
  background: rgba(6, 182, 212, 0.07);
  border: 1px solid rgba(6, 182, 212, 0.2);
}

.drawer-block.leverage {
  background: rgba(245, 158, 11, 0.07);
  border: 1px solid rgba(245, 158, 11, 0.2);
}

.drawer-block-label {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.58rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #38bdf8;
  margin-bottom: 4px;
}

.drawer-block.leverage .drawer-block-label {
  color: #fbbf24;
}

.drawer-block p {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.drawer-headline {
  font-family: var(--font-heading);
  font-size: 0.98rem;
  font-weight: 700;
  line-height: 1.4;
  color: #f8fafc;
}

.drawer-note {
  font-size: 0.68rem;
  font-style: italic;
  color: var(--text-dim);
  line-height: 1.5;
}

.drawer-h2h {
  margin-top: auto;
  padding: 10px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.025);
  border: 1px solid var(--border-color);
}

.drawer-h2h-title {
  font-size: 0.56rem;
  font-weight: 700;
  letter-spacing: 0.09em;
  text-transform: uppercase;
  color: var(--text-dim);
  margin-bottom: 5px;
}

.drawer-h2h-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.7rem;
  color: var(--text-muted);
}

.drawer-loading {
  padding: 18px 8px;
  text-align: center;
  font-size: 0.7rem;
  color: var(--text-dim);
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

/* ---------- Responsive ---------- */

@media (max-width: 1280px) {
  .broadcast-main {
    grid-template-columns: minmax(0, 1fr) 370px;
  }
  .broadcast-main.companion-is-collapsed {
    grid-template-columns: minmax(0, 1fr) 44px;
  }
  .score-bug {
    min-width: 340px;
  }
}

@media (max-width: 1080px) {
  .broadcast-main {
    grid-template-columns: minmax(0, 1fr) 344px;
    gap: 10px;
  }
  .match-meta {
    display: none;
  }
}

@media (max-width: 960px) {
  .broadcast-main,
  .broadcast-main.companion-is-collapsed {
    grid-template-columns: minmax(0, 1fr);
  }
  .companion {
    position: static;
    max-height: none;
  }
  .companion.collapsed {
    min-height: 44px;
    max-height: 44px;
  }
  .companion-tab {
    flex-direction: row;
    justify-content: center;
    gap: 10px;
    padding: 0 10px;
  }
  .companion-tab-score,
  .companion-tab-overs {
    writing-mode: horizontal-tb;
  }
  .companion-body {
    max-height: none;
    overflow: visible;
  }
  .video-frame {
    max-height: none;
  }
  .bar-divider,
  .bar-right {
    display: none;
  }
}

@media (max-width: 640px) {
  .broadcast-shell {
    padding: 10px 12px 14px;
    gap: 10px;
  }
  .broadcast-bar {
    min-height: 52px;
    padding: 0 12px;
    gap: 10px;
  }
  .brand-icon {
    width: 16px;
    height: 16px;
  }
  .brand-wordmark {
    font-size: 1.05rem;
  }
  .match-title {
    font-size: 0.82rem;
  }
  .match-meta,
  .transport-meta,
  .stage-credit {
    display: none;
  }
  .stage-badges .stage-chip:nth-child(2) {
    display: none;
  }
  .score-bug {
    left: 8px;
    right: 8px;
    bottom: 8px;
    min-width: 0;
    max-width: none;
    padding: 8px 10px 9px;
  }
  .bug-team {
    font-size: 0.8rem;
  }
  .bug-score {
    font-size: 1.25rem;
  }
  .bug-overs {
    font-size: 0.64rem;
  }
  .bug-eq {
    margin-top: 3px;
    font-size: 0.68rem;
  }
  .bug-win {
    margin-top: 6px;
  }
  .bug-win-labels {
    margin-bottom: 3px;
    font-size: 0.55rem;
  }
  .bug-win-track {
    height: 3px;
  }
  .bug-balls {
    margin-top: 6px;
    gap: 3px;
  }
  .bug-balls-label {
    font-size: 0.55rem;
  }
  .ball-chip.small {
    width: 20px;
    height: 20px;
    font-size: 0.58rem;
  }
  .stage-top {
    padding: 9px 10px;
  }
  .stage-paused {
    top: 44px;
    transform: translateX(-50%);
    font-size: 0.65rem;
    padding: 0.36rem 0.7rem;
  }
  .video-frame {
    min-height: 240px;
  }
  .transport {
    gap: 4px;
    padding: 5px 6px;
  }
  .transport-btn {
    min-height: 36px;
    padding: 0.38rem 0.5rem;
    font-size: 0.68rem;
  }
  .transport-primary {
    min-width: 72px;
  }
  .speed-pill {
    min-width: 28px;
    min-height: 30px;
  }
  .icon-btn {
    min-width: 34px;
    min-height: 34px;
  }
  .timeline-strip {
    padding: 9px 10px 8px;
  }
  .companion-body {
    padding: 12px;
  }
  .moment-drawer {
    width: 100%;
    max-width: 100%;
  }
  .timeline-hint {
    display: none;
  }
}

@media (max-width: 390px) {
  .match-stage {
    display: none;
  }
  .transport-btn {
    font-size: 0.64rem;
    padding: 0.38rem 0.42rem;
  }
  .transport-primary {
    min-width: 66px;
  }
  .speed-pill {
    min-width: 26px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}

/* ---------- Adaptive AI Match Catch-Up ---------- */

.catchup-seg {
  display: flex;
  gap: 2px;
  margin-bottom: 8px;
  padding: 2px;
  background: #080d15;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
}

.catchup-seg button {
  flex: 1;
  min-height: 26px;
  border-radius: var(--radius-xs);
  font-size: 0.66rem;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: var(--text-dim);
}

.catchup-seg button:hover {
  color: var(--text-muted);
  background: rgba(255, 255, 255, 0.03);
}

.catchup-seg button.active {
  color: #f8fafc;
  background: #172130;
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.28);
}

.catchup-window {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 7px;
  font-size: 0.62rem;
  line-height: 1.35;
  color: var(--text-dim);
}

.catchup-window span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.catchup-window-count {
  margin-left: auto;
  flex-shrink: 0;
  color: var(--text-dim);
}

.catchup-bullets {
  list-style: none;
  margin: 8px 0 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.catchup-bullets li {
  position: relative;
  padding-left: 11px;
  font-size: 0.71rem;
  line-height: 1.45;
  color: var(--text-muted);
}

.catchup-bullets li::before {
  content: '';
  position: absolute;
  left: 1px;
  top: 0.48em;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(56, 189, 248, 0.7);
}

.catchup-tactic {
  margin-top: 8px;
  padding: 7px 9px;
  border-radius: var(--radius-sm);
  background: rgba(56, 189, 248, 0.06);
  border: 1px solid rgba(56, 189, 248, 0.16);
  font-size: 0.69rem;
  line-height: 1.45;
  color: #bae6fd;
}

.catchup-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
  font-size: 0.6rem;
  color: var(--text-dim);
}

.src-badge {
  padding: 0.1rem 0.36rem;
  border-radius: var(--radius-full);
  border: 1px solid #26313f;
  background: #0d1521;
  font-size: 0.55rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.src-badge.gemini {
  color: #7dd3fc;
  border-color: rgba(56, 189, 248, 0.35);
  background: rgba(56, 189, 248, 0.08);
}

.catchup-note {
  margin-top: 6px;
  font-size: 0.66rem;
  line-height: 1.45;
  color: #fbbf24;
}

.tp-block {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed var(--border-color);
}

.tp-title {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 6px;
  font-size: 0.63rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--text-muted);
}

.tp-item {
  margin-bottom: 6px;
  padding: 8px 9px;
  border-radius: var(--radius-sm);
  background: #0b111b;
  border: 1px solid #1a2534;
}

.tp-item:last-child {
  margin-bottom: 0;
}

.tp-top {
  display: flex;
  align-items: flex-start;
  gap: 6px;
}

.tp-badge {
  flex-shrink: 0;
  padding: 0.1rem 0.34rem;
  border-radius: var(--radius-full);
  background: #131c29;
  font-size: 0.54rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #94a3b8;
}

.tp-badge.hot {
  color: #fbbf24;
  background: rgba(245, 185, 66, 0.12);
}

.tp-label {
  font-size: 0.71rem;
  font-weight: 600;
  line-height: 1.3;
  color: #e2e8f0;
}

.tp-stats {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 5px;
  font-size: 0.64rem;
  color: var(--text-muted);
}

.tp-delta {
  margin-left: auto;
  color: var(--text-dim);
}

.tp-why {
  margin-top: 5px;
  font-size: 0.68rem;
  line-height: 1.45;
  color: var(--text-muted);
}

.tp-jump {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-height: 24px;
  margin-top: 6px;
  padding: 0.14rem 0.34rem;
  border-radius: var(--radius-xs);
  font-size: 0.62rem;
  font-weight: 700;
  color: #7dd3fc;
}

.tp-jump:hover {
  background: rgba(56, 189, 248, 0.1);
  color: #bae6fd;
}

.tp-item.spotlight {
  border-color: rgba(56, 189, 248, 0.45);
  background: rgba(56, 189, 248, 0.08);
}

.tp-jump.active {
  background: rgba(56, 189, 248, 0.16);
  color: #bae6fd;
}

.catchup-idle {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 7px;
}

.catchup-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 9px;
}

.checkpoint-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 26px;
  padding: 0.22rem 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(56, 189, 248, 0.3);
  background: rgba(56, 189, 248, 0.08);
  font-size: 0.63rem;
  font-weight: 700;
  color: #bae6fd;
}

.checkpoint-btn:hover {
  background: rgba(56, 189, 248, 0.16);
}

.checkpoint-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.checkpoint-btn.recap {
  border-color: rgba(52, 211, 153, 0.35);
  background: rgba(52, 211, 153, 0.1);
}

.checkpoint-btn.recap:hover:not(:disabled) {
  background: rgba(52, 211, 153, 0.18);
}

.checkpoint-note {
  font-size: 0.6rem;
  color: var(--text-dim);
}

.catchup-scope {
  margin: -2px 0 8px;
  padding-left: 6px;
  border-left: 2px solid rgba(52, 211, 153, 0.45);
  font-size: 0.6rem;
  line-height: 1.4;
  color: var(--text-dim);
}

/* On-demand key-moment clips; independent of replay transport. */
.highlight-dialog { width: min(900px, 94vw); max-height: 92vh; overflow: auto;
  color: #e2e8f0; background: #101827; border: 1px solid #334155;
  border-radius: 16px; padding: 20px; }
.highlight-dialog::backdrop { background: rgb(0 0 0 / 78%); }
.highlight-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.highlight-head h2 { margin: 0; font-size: 18px; }
.highlight-dialog p { font-size: 13px; color: #94a3b8; margin: 12px 0; }
.highlight-dialog video { display: block; width: 100%; max-height: 65vh; margin: 12px 0; background: black; }
.independent-highlights-stage { border: 1px solid #334155; border-radius: 14px; overflow: hidden; background: #101827; }
.independent-highlights-head, .independent-tracker-score { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding: 12px 16px; color: #e2e8f0; }
.independent-highlights-head span, .independent-tracker-score > span:first-child { color: #94a3b8; font-size: 12px; }
.independent-highlights-stage video { display: block; width: 100%; aspect-ratio: 16 / 9; background: black; }
.independent-highlights-stage p { margin: 0; padding: 12px 16px; font-size: 12px; color: #94a3b8; }
.independent-tracker-score { border-top: 1px solid #334155; font-size: 13px; }

```

## library.css
```css
/* ==========================================================================
   MatchLens product shell: brand splash, discovery library, library nav.
   Shares the existing obsidian / cyan / amber tokens from index.css.
   ========================================================================== */

/* ---------- Brand splash ---------- */

.splash {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 42%, rgba(6, 182, 212, 0.18), transparent 52%),
    radial-gradient(circle at 50% 108%, rgba(245, 185, 66, 0.08), transparent 46%),
    #070a10;
  opacity: 1;
  transition: opacity 0.26s ease;
}

.splash.is-leaving {
  opacity: 0;
}

.splash-grid {
  position: absolute;
  inset: -20%;
  background-image:
    linear-gradient(rgba(56, 189, 248, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(56, 189, 248, 0.05) 1px, transparent 1px);
  background-size: 64px 64px;
  -webkit-mask-image: radial-gradient(circle at 50% 45%, #000 0%, transparent 62%);
  mask-image: radial-gradient(circle at 50% 45%, #000 0%, transparent 62%);
  opacity: 0.75;
}

.splash-glow {
  position: absolute;
  width: 440px;
  height: 440px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(56, 189, 248, 0.22), transparent 66%);
  filter: blur(6px);
  animation: splash-breathe 1.4s ease-out both;
}

.splash-mark {
  position: relative;
  display: grid;
  place-items: center;
  width: 118px;
  height: 118px;
}

.splash-ring {
  position: absolute;
  border-radius: 50%;
  border: 1px solid rgba(56, 189, 248, 0.4);
}

.splash-ring-outer {
  inset: 0;
  animation: splash-pulse 1.25s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}

.splash-ring-inner {
  inset: 16px;
  border-color: rgba(245, 185, 66, 0.28);
  animation: splash-pulse 1.25s 0.1s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}

.splash-lens {
  color: var(--accent);
  filter: drop-shadow(0 0 22px rgba(56, 189, 248, 0.6));
  animation: splash-lens 1s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}

.splash-wordmark {
  font-family: var(--font-heading);
  font-size: clamp(2rem, 6vw, 3rem);
  font-weight: 800;
  letter-spacing: -0.045em;
  color: var(--text-main);
  animation: splash-rise 0.6s 0.18s ease-out both;
}

.splash-wordmark span {
  color: var(--accent);
}

.splash-tagline {
  font-size: 0.78rem;
  letter-spacing: 0.32em;
  text-transform: uppercase;
  color: var(--text-muted);
  animation: splash-rise 0.6s 0.3s ease-out both;
}

@keyframes splash-pulse {
  0% { transform: scale(0.5); opacity: 0; }
  55% { opacity: 1; }
  100% { transform: scale(1); opacity: 0.55; }
}

@keyframes splash-lens {
  0% { transform: scale(0.55) rotate(-18deg); opacity: 0; }
  100% { transform: scale(1) rotate(0); opacity: 1; }
}

@keyframes splash-breathe {
  0% { transform: scale(0.6); opacity: 0; }
  60% { opacity: 1; }
  100% { transform: scale(1); opacity: 0.7; }
}

@keyframes splash-rise {
  0% { transform: translateY(10px); opacity: 0; }
  100% { transform: translateY(0); opacity: 1; }
}

/* ---------- Library shell and navigation ---------- */

.library-shell {
  max-width: 1600px;
  margin: 0 auto;
  padding: 0 28px 56px;
}

.library-nav {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 14px 0 16px;
  background: linear-gradient(180deg, rgba(7, 10, 16, 0.97) 64%, rgba(7, 10, 16, 0));
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

.library-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.library-tagline {
  margin-left: 6px;
  padding-left: 12px;
  border-left: 1px solid var(--border-color);
  font-size: 0.72rem;
  color: var(--text-dim);
  white-space: nowrap;
}

.library-links {
  display: flex;
  gap: 2px;
}

.library-links button {
  padding: 0.42rem 0.72rem;
  border-radius: var(--radius-full);
  font-size: 0.78rem;
  color: var(--text-muted);
}

.library-links button:hover {
  color: var(--text-main);
  background: rgba(255, 255, 255, 0.05);
}

.library-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.search-field {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  min-width: 258px;
  padding: 0 0.8rem;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-full);
  color: var(--text-dim);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.search-field:focus-within {
  border-color: rgba(56, 189, 248, 0.5);
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.1);
}

.search-field input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-main);
  font-family: inherit;
  font-size: 0.8rem;
}

.search-field input::placeholder {
  color: var(--text-dim);
}

.search-clear {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.07);
  color: var(--text-muted);
}

.search-clear:hover {
  color: var(--text-main);
  background: rgba(255, 255, 255, 0.14);
}

.season-field {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 0.75rem;
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-full);
  color: var(--text-dim);
}

.season-field select {
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-main);
  font-size: 0.78rem;
  cursor: pointer;
}

.season-field option {
  background: var(--bg-card);
  color: var(--text-main);
}

.library-banner {
  margin-top: 6px;
}

.library-main {
  padding-top: 4px;
}

/* ---------- Featured hero ---------- */

.library-hero {
  position: relative;
  display: flex;
  align-items: flex-end;
  min-height: 366px;
  margin: 10px 0 34px;
  border: 1px solid var(--border-color);
  border-radius: 20px;
  overflow: hidden;
  isolation: isolate;
}

.hero-art {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: linear-gradient(118deg, var(--team-a) 0%, #06090f 52%, var(--team-b) 122%);
}

.hero-art::before {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 82% 16%, rgba(255, 255, 255, 0.16), transparent 55%),
    radial-gradient(circle at 6% 92%, rgba(0, 0, 0, 0.55), transparent 62%);
}

.hero-art::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    0deg,
    rgba(6, 9, 15, 0.95) 4%,
    rgba(6, 9, 15, 0.55) 48%,
    rgba(6, 9, 15, 0) 84%
  );
}

.hero-code {
  position: absolute;
  top: 24px;
  font-family: var(--font-heading);
  font-size: clamp(4rem, 11vw, 8.6rem);
  font-weight: 800;
  letter-spacing: -0.06em;
  line-height: 1;
  color: rgba(255, 255, 255, 0.15);
  user-select: none;
}

.hero-code-a {
  left: 34px;
}

.hero-code-b {
  right: 34px;
  color: rgba(255, 255, 255, 0.2);
}

.hero-lens {
  position: absolute;
  top: 50%;
  right: 16%;
  transform: translateY(-50%);
  color: rgba(255, 255, 255, 0.16);
}

.hero-content {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 11px;
  max-width: 680px;
  padding: 32px 36px;
}

.hero-kicker {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 7px;
  padding: 0.3rem 0.64rem;
  border: 1px solid rgba(245, 185, 66, 0.26);
  border-radius: var(--radius-full);
  background: rgba(245, 185, 66, 0.1);
  color: #fbbf24;
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.hero-title {
  font-family: var(--font-heading);
  font-size: clamp(1.8rem, 3.6vw, 3rem);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1.05;
  color: var(--text-main);
}

.hero-vs {
  margin: 0 0.4em;
  font-size: 0.52em;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: uppercase;
  color: var(--text-dim);
}

.hero-meta {
  font-size: 0.82rem;
  color: var(--text-muted);
}

.hero-line {
  max-width: 52ch;
  font-size: 0.86rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.hero-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  margin-top: 4px;
}

.hero-cta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0.74rem 1.4rem;
  border-radius: var(--radius-full);
  background: linear-gradient(180deg, #4fc3f7, var(--accent-cyan));
  box-shadow: 0 10px 26px rgba(6, 182, 212, 0.28);
  color: #04121a;
  font-size: 0.86rem;
  font-weight: 800;
}

.hero-cta:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 14px 32px rgba(6, 182, 212, 0.38);
}

.hero-source {
  font-size: 0.7rem;
  letter-spacing: 0.04em;
  color: var(--text-dim);
}

/* ---------- Shelves ---------- */

.shelf {
  margin-bottom: 34px;
}

.shelf-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}

.shelf-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: var(--font-heading);
  font-size: 1.12rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--text-main);
}

.shelf-sub {
  margin-top: 3px;
  font-size: 0.74rem;
  color: var(--text-dim);
}

.shelf-count {
  font-size: 0.64rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-dim);
  white-space: nowrap;
}

.shelf-row {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 268px;
  gap: 12px;
  padding: 2px 2px 10px;
  overflow-x: auto;
  overflow-y: hidden;
  scroll-snap-type: x proximity;
}

/* ---------- Match cards ---------- */

.match-card {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--border-color);
  border-radius: 14px;
  background: var(--bg-card);
  scroll-snap-align: start;
  transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}

.match-card:hover {
  transform: translateY(-3px);
  border-color: var(--border-highlight);
  box-shadow: 0 16px 34px rgba(0, 0, 0, 0.42);
}

.match-card-hit {
  display: block;
  width: 100%;
  padding: 0;
  text-align: left;
}

.match-card-hit:disabled {
  cursor: progress;
}

.match-card-art {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 112px;
  padding: 0 14px;
  overflow: hidden;
  background: linear-gradient(
    128deg,
    var(--team-a) 0%,
    var(--team-a-soft) 40%,
    #070b12 63%,
    var(--team-b) 120%
  );
}

.match-card-art::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.18), transparent 62%),
    linear-gradient(180deg, transparent 45%, rgba(5, 8, 13, 0.72));
}

.match-card-code {
  position: relative;
  z-index: 1;
  font-family: var(--font-heading);
  font-size: 1.6rem;
  font-weight: 800;
  letter-spacing: -0.03em;
  color: #fff;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.6);
}

.match-card-vs {
  position: relative;
  z-index: 1;
  font-size: 0.58rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.72);
}

.match-card-play {
  position: absolute;
  right: 12px;
  bottom: 10px;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 50%;
  background: rgba(7, 10, 16, 0.62);
  color: #fff;
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.match-card:hover .match-card-play,
.match-card-hit:focus-visible .match-card-play {
  opacity: 1;
  transform: translateY(0);
}

.match-card-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 13px 14px;
}

.match-card-teams {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1.3;
  color: var(--text-main);
}

.match-card-teams em {
  font-style: normal;
  font-size: 0.68rem;
  font-weight: 500;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-dim);
}

.match-card-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  font-size: 0.68rem;
  color: var(--text-muted);
}

.match-card-stage {
  padding: 0.04rem 0.28rem;
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: var(--radius-xs);
  font-size: 0.55rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #fbbf24;
}

.match-card-venue {
  overflow: hidden;
  font-size: 0.68rem;
  color: var(--text-dim);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.match-card-busy {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(7, 10, 16, 0.74);
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
  color: var(--accent);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* ---------- Team browsing ---------- */

.team-browse {
  margin: 10px 0 40px;
}

.team-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 8px;
}

.team-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0.6rem 0.8rem;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  background: var(--bg-card);
  color: var(--text-muted);
  font-size: 0.78rem;
  text-align: left;
}

.team-chip:hover {
  border-color: var(--border-highlight);
  background: var(--bg-card-hover);
  color: var(--text-main);
}

.team-chip.active {
  border-color: rgba(56, 189, 248, 0.55);
  color: var(--text-main);
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.2);
}

.team-chip-dot {
  flex-shrink: 0;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--team);
  box-shadow: 0 0 9px var(--team);
}

.team-chip-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.team-chip-count {
  padding: 0.1rem 0.4rem;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.05);
  font-size: 0.64rem;
  color: var(--text-dim);
}

/* ---------- Search results ---------- */

.library-results {
  margin-top: 16px;
}

.results-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.results-title {
  font-family: var(--font-heading);
  font-size: 1.35rem;
  font-weight: 700;
  letter-spacing: -0.025em;
  color: var(--text-main);
}

.results-sub {
  margin-top: 3px;
  font-size: 0.76rem;
  color: var(--text-dim);
}

.results-clear {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0.42rem 0.78rem;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-full);
  background: var(--bg-card);
  color: var(--text-muted);
  font-size: 0.72rem;
  white-space: nowrap;
}

.results-clear:hover {
  border-color: var(--border-highlight);
  color: var(--text-main);
}

.results-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 12px;
}

.results-more {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 20px auto 0;
  padding: 0.55rem 1rem;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-full);
  background: var(--bg-card);
  color: var(--text-muted);
  font-size: 0.78rem;
}

.results-more:hover {
  border-color: rgba(56, 189, 248, 0.45);
  color: var(--text-main);
}

.results-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 64px 16px;
  border: 1px dashed var(--border-color);
  border-radius: 14px;
  color: var(--text-muted);
  font-size: 0.84rem;
  text-align: center;
}

/* ---------- Loading skeletons ---------- */

.library-loading {
  position: relative;
  padding-top: 8px;
}

.skeleton {
  border: 1px solid var(--border-color);
  border-radius: 14px;
  background: linear-gradient(90deg, var(--bg-card), #16202e, var(--bg-card));
  background-size: 200% 100%;
  animation: skeleton-sweep 1.4s linear infinite;
}

.skeleton-hero {
  height: 340px;
  margin-bottom: 30px;
  border-radius: 20px;
}

.skeleton-row {
  margin-bottom: 26px;
}

.skeleton-heading {
  width: 200px;
  height: 16px;
  margin-bottom: 12px;
  border-radius: 6px;
}

.skeleton-cards {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.skeleton-card {
  height: 188px;
}

.library-loading-label {
  position: absolute;
  top: 172px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 0.7rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-dim);
}

@keyframes skeleton-sweep {
  to { background-position: -200% 0; }
}

/* ---------- Library footer ---------- */

.library-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 40px;
  padding-top: 20px;
  border-top: 1px solid var(--border-color);
  font-size: 0.7rem;
  color: var(--text-dim);
}

.library-footer-dot {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: var(--text-dim);
}

/* ---------- Broadcast bar additions ---------- */

.bar-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  padding: 0.38rem 0.7rem;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-full);
  background: var(--bg-inset);
  color: var(--text-muted);
  font-size: 0.76rem;
}

.bar-back:hover {
  border-color: var(--border-highlight);
  color: var(--text-main);
}

.bar-sim {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 0.3rem 0.62rem;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-full);
  background: var(--bg-inset);
  color: var(--text-muted);
  font-size: 0.66rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

/* ---------- Library responsive ---------- */

@media (max-width: 1180px) {
  .library-links {
    display: none;
  }
  .library-shell {
    padding: 0 18px 44px;
  }
}

@media (max-width: 860px) {
  .library-nav {
    flex-wrap: wrap;
    gap: 10px;
  }
  .library-brand {
    flex: 1;
  }
  .library-tools {
    width: 100%;
  }
  .search-field {
    flex: 1;
    min-width: 0;
  }
  .library-hero {
    min-height: 330px;
    margin-bottom: 26px;
  }
  .hero-content {
    padding: 26px 22px;
  }
  .hero-title {
    font-size: 1.7rem;
  }
  .hero-code {
    font-size: 4.6rem;
  }
  .hero-lens {
    display: none;
  }
  .shelf-row {
    grid-auto-columns: 240px;
  }
  .skeleton-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .library-shell {
    padding: 0 12px 36px;
  }
  .library-tagline {
    display: none;
  }
  .library-hero {
    min-height: 300px;
    border-radius: 16px;
  }
  .hero-content {
    gap: 10px;
    padding: 22px 16px;
  }
  .hero-code {
    top: 16px;
    font-size: 3.6rem;
  }
  .hero-code-a {
    left: 16px;
  }
  .hero-code-b {
    right: 16px;
  }
  .hero-line {
    font-size: 0.78rem;
  }
  .hero-actions {
    width: 100%;
  }
  .hero-cta {
    width: 100%;
    justify-content: center;
  }
  .shelf-row {
    grid-auto-columns: 82%;
  }
  .shelf-count {
    display: none;
  }
  .team-grid,
  .results-grid {
    grid-template-columns: 1fr;
  }
  .results-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }
  .bar-back {
    padding: 0.38rem 0.5rem;
  }
  .bar-back span {
    display: none;
  }
  .skeleton-cards {
    grid-template-columns: 1fr;
  }
  .skeleton-hero {
    height: 300px;
  }
  .library-loading-label {
    font-size: 0.62rem;
  }
}

```
