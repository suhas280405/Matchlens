# Browser session change: feature contract

Baseline revision: `26f6c3c` (Render demo before session isolation).
This inventory was recorded before implementation. Test outputs are saved in
`.tmp-session-baseline-*`; results and deployed verification are appended below.

| Existing feature | Behavior to preserve | Regression coverage |
| --- | --- | --- |
| Featured library | Only RCB–MI is playable in deployment; open paused at 149/7, 18.0 | Demo deployment test; browser check |
| Replay | Same deliveries, score arithmetic, play/pause, step, speed, seek, jump and reset | Existing replay transport tests; session isolation tests |
| Live updates | Initial snapshot, ordered revisions, reconnect state and stale-command rejection | Existing transport/controller tests; session socket tests |
| Missed recap | Saved delivery checkpoint to pinned replay position; no future or earlier events | Existing catch-up tests; session checkpoint and window tests |
| Full recap | Match start through selected position; manual generation and explicit refresh | Existing catch-up/controller tests; session cache tests |
| Checkpoints | Save/list/delete for the current viewer; survive navigation | Existing checkpoint tests; cross-session ownership tests |
| AI | Same prompt, model, evidence validation and recorded-facts fallback | Existing AI/cluster/comparison tests; identical-context test |
| AI Compare | Same-window Gemini/Groq experiment; busy/error/cache behavior | Existing comparison tests; per-session service test |
| Delivery explanation | Only replayed deliveries, correct selected ball and matchup | Existing controller tests; session future-delivery rejection |
| Analyst | Same bounded tactics, players, history and charts | Existing analyst tests; isolated cursor checks |
| Video/highlights | Independent clock; mapped clips and return restore footage | Existing media/highlight tests; public byte range/browser check |
| Frontend reliability | Pending actions, timeouts, navigation cancellation, reset guards | Existing frontend controller tests; identity transport tests |

## Intended change only

Each browser stores a random anonymous ID and uses it on HTTP requests and its
WebSocket. Mutable replay, recap cache and comparison state belong to that ID.
Checkpoint rows use the same viewer ID. Dataset, analytics database, footage,
AI model configuration and cricket calculations stay shared and unchanged.
Tabs in the same browser share the ID. Restricted browser storage falls back to
an in-memory ID for that page. This is demo separation, not account authentication.
The deployment remains one service, one instance, one worker.

## Session lifecycle

Disconnected idle sessions expire after two hours. At most 32 replay sessions
are retained; connected sockets and in-flight requests are not evicted. Full
capacity returns a retryable error instead of taking another active viewer's state.
Server restart resets replay state; checkpoints remain subject to Render's
existing temporary-disk behavior. Headerless legacy API calls retain their
previous shared default behavior for compatibility.

## Before/after verification

| Check | Before | After implementation |
| --- | --- | --- |
| Backend suite | 74 passed | 79 passed |
| Frontend suite | 40 passed | 44 passed |
| Production frontend build | Passed | Passed |
| Four replay/socket states | Shared state (previous live audit) | Automated isolated states passed |
| Checkpoint ownership | Default shared viewer | Automated save/list/delete isolation passed |
| Anonymous identity | Absent | Persistence, separate storage, blocked storage and invalid value tests passed |
| HTTP/socket identity | Absent | Same ID on HTTP, checkpoint write and socket reconnect passed |
| Cricket/AI context | Existing implementation | Exact context equality with original deterministic pipeline passed |

Automated tests use a grounded test writer for session recap checks; they do not
claim live model quality. Browser/media regression tests exercise controllers,
not every physical browser's playback engine. Live checks are recorded separately
in `browser_session_verification.json` after deployment.

## Deployed verification

Revision `913b5e9` is live at https://matchlens-demo-us.onrender.com.
Four simultaneous clients had distinct stream IDs and held positions 31, 100,
238 and 244. Checkpoint lists and deletion ownership stayed isolated. Each
client advanced one delivery and generated its own missed recap; all four
Gemini narratives passed validation (6.01–21.15 seconds). Resetting client 1
left positions 101, 239 and 245 unchanged for the other clients. Reconnecting
client 2 retained position 101. Analyst data and video byte-range delivery passed.

Browser checks passed: featured entry, checkpoint save, step, AI-assisted missed
recap, Analyst overview, independent footage, mapped highlight playback and return,
and checkpoint retention after page reload. The 14 core calculation, narrative,
controller and media files listed in the JSON report are byte-equivalent to the
baseline after normalizing line endings.

One earlier test run stopped at an HTTP state-read timeout (45 seconds). The
complete rerun passed without retries. This is a short functional concurrency
check, not a claim of sustained-load reliability or guaranteed model latency.
The existing free-plan cold starts, video bandwidth and AI quota limits remain.
