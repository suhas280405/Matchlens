# Reusable UI components

Custom React components; no separate primitive library.

## `frontend/src/components/AnalystFeed.jsx`

```jsx
import React, { useState } from 'react';
import { History, Swords, User, Activity, ChevronDown, ChevronRight } from 'lucide-react';
import { shortTeam } from '../lib/matchView';

function Accordion({ id, title, icon, summary, openId, setOpenId, children }) {
  const open = openId === id;
  return (
    <div className="accordion">
      <button className="accordion-head" onClick={() => setOpenId(open ? null : id)} aria-expanded={open}>
        <span className="accordion-title">
          {icon}
          {title}
        </span>
        <span className="accordion-sub">{open ? '' : summary}</span>
        {open ? <ChevronDown size={12} color="#64748b" /> : <ChevronRight size={12} color="#64748b" />}
      </button>
      {open && <div className="accordion-body">{children}</div>}
    </div>
  );
}

function filterCaption(filters) {
  if (!filters || !filters.balls_remaining) return '';
  const [bMin, bMax] = filters.balls_remaining;
  const [wMin, wMax] = filters.wickets_lost || [];
  const [rMin, rMax] = filters.runs_needed || [];
  const before = filters.before_date ? ` · played before ${filters.before_date}` : '';
  return `Window: balls left ${bMin}–${bMax} · ${wMin}–${wMax} wkts down · ${rMin}–${rMax} runs needed${before}`;
}

function PlayerTab({ player, kind }) {
  if (!player) return <span className="mini-empty">Waiting for the next ball…</span>;

  if (kind === 'bowler') {
    return (
      <>
        <div className="player-name">{player.name}</div>
        <div className="metric-grid">
          <div className="metric"><span className="metric-label">Wickets</span><span className="metric-value info">{player.wickets}</span></div>
          <div className="metric"><span className="metric-label">Runs</span><span className="metric-value">{player.runs}</span></div>
          <div className="metric"><span className="metric-label">Overs</span><span className="metric-value">{player.overs}</span></div>
          <div className="metric"><span className="metric-label">Economy</span><span className="metric-value">{player.economy}</span></div>
          <div className="metric"><span className="metric-label">Maidens</span><span className="metric-value">{player.maidens}</span></div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="player-name">{player.name}</div>
      <div className="metric-grid">
        <div className="metric"><span className="metric-label">Runs</span><span className="metric-value info">{player.runs}</span></div>
        <div className="metric"><span className="metric-label">Balls</span><span className="metric-value">{player.balls}</span></div>
        <div className="metric"><span className="metric-label">Strike rate</span><span className="metric-value">{player.strike_rate}</span></div>
        <div className="metric"><span className="metric-label">Fours</span><span className="metric-value">{player.fours}</span></div>
        <div className="metric"><span className="metric-label">Sixes</span><span className="metric-value">{player.sixes}</span></div>
        <div className="metric"><span className="metric-label">On strike</span><span className="metric-value">{player.is_on_strike ? 'Yes' : 'No'}</span></div>
      </div>
    </>
  );
}

export default function AnalystFeed({ state, matchTwin, h2h }) {
  const [openId, setOpenId] = useState('twin');
  const [playerTab, setPlayerTab] = useState('striker');

  if (!state) {
    return <div className="mini-empty">Connecting to the live replay…</div>;
  }

  const winPct =
    matchTwin && matchTwin.win_percentage != null && Number.isFinite(Number(matchTwin.win_percentage))
      ? Math.max(0, Math.min(100, Number(matchTwin.win_percentage)))
      : null;
  const sampleSize = Number(matchTwin?.total_historical_matches || 0);
  const hasSamples = Boolean(matchTwin?.has_enough_samples) && winPct != null;
  const twinSummary = matchTwin
    ? hasSamples
      ? `${winPct}% · ${sampleSize} matches`
      : `${sampleSize} comparable match${sampleSize === 1 ? '' : 'es'}`
    : 'Loading precedents…';

  const h2hSummary = h2h && h2h.balls_faced > 0 ? `${h2h.runs_scored} runs · ${h2h.balls_faced} balls` : 'First encounter';

  const activePlayer =
    playerTab === 'striker' ? state.striker : playerTab === 'non_striker' ? state.non_striker : state.current_bowler;

  return (
    <>
      <div className="analyst-summary">
        <div className="analyst-summary-head">
          <span className="label">Similar-situation chase win rate</span>
          <span className="value">{hasSamples ? `${winPct}%` : '—'}</span>
        </div>
        <div className="analyst-summary-track" aria-hidden="true">
          <span style={{ width: `${hasSamples ? winPct : 0}%` }} />
        </div>
        <div className="analyst-summary-foot">
          {matchTwin ? (
            <>
              <span>
                {sampleSize.toLocaleString()} historical {sampleSize === 1 ? 'match' : 'matches'}
              </span>
              <span>{hasSamples ? `${(100 - winPct).toFixed(1)}% defended` : 'Not enough samples'}</span>
            </>
          ) : (
            <span>Loading precedents…</span>
          )}
        </div>
        {matchTwin?.note && <div className="analyst-summary-note">{matchTwin.note}</div>}
        {matchTwin?.filters && (
          <div className="analyst-summary-note">{filterCaption(matchTwin.filters)}</div>
        )}
      </div>

      <Accordion
        id="twin"
        title="Historical match twins"
        icon={<History size={12} />}
        summary={twinSummary}
        openId={openId}
        setOpenId={setOpenId}
      >
        {matchTwin && matchTwin.similar_matches && matchTwin.similar_matches.length > 0 ? (
          matchTwin.similar_matches.map((m, index) => (
            <div key={`${m.match_id}-${index}`} className={`twin-row${m.chase_won ? ' won' : ''}`}>
              <div className="twin-row-top">
                <span className="twin-teams" title={`${m.batting_team} vs ${m.bowling_team}`}>
                  {shortTeam(m.batting_team)} vs {shortTeam(m.bowling_team)}
                </span>
                <span className="twin-season">{m.season}</span>
                {index === 0 && <span className="closest-tag">Closest</span>}
                <span className="twin-result">{m.chase_won ? 'CHASE WON' : 'DEFENDED'}</span>
              </div>
              <div className="twin-situation">
                {m.runs_needed} needed off {m.balls_remaining} · {m.current_wickets} wkts down
              </div>
            </div>
          ))
        ) : (
          <span className="mini-empty">
            {matchTwin ? 'No comparable historical chases in this window.' : 'Searching historical IPL situations…'}
          </span>
        )}
      </Accordion>

      <Accordion
        id="matchup"
        title="Active matchup"
        icon={<Swords size={12} />}
        summary={h2hSummary}
        openId={openId}
        setOpenId={setOpenId}
      >
        <div className="matchup-title">
          <strong>{state.striker?.name || 'Striker'}</strong> vs <span className="bowler">{state.current_bowler?.name || 'Bowler'}</span>
        </div>

        {h2h && h2h.balls_faced > 0 ? (
          <>
            <div className="metric-caption">Career IPL head-to-head</div>
            <div className="metric-grid">
              <div className="metric"><span className="metric-label">Runs</span><span className="metric-value info">{h2h.runs_scored}</span></div>
              <div className="metric"><span className="metric-label">Balls</span><span className="metric-value">{h2h.balls_faced}</span></div>
              <div className="metric"><span className="metric-label">Dismissals</span><span className={`metric-value ${h2h.dismissals > 0 ? 'danger' : 'good'}`}>{h2h.dismissals}</span></div>
              <div className="metric"><span className="metric-label">Strike rate</span><span className="metric-value">{h2h.strike_rate}</span></div>
              <div className="metric"><span className="metric-label">Dot ball %</span><span className="metric-value">{h2h.dot_ball_pct}</span></div>
              <div className="metric"><span className="metric-label">Boundaries</span><span className="metric-value">{h2h.fours}×4 · {h2h.sixes}×6</span></div>
            </div>
            <div className="matchup-title" style={{ marginTop: 6, marginBottom: 0 }}>
              {h2h.dismissals > 1 ? 'Bowler has the edge in this duel.' : 'Batter has the edge in this duel.'}
            </div>
          </>
        ) : (
          <div className="matchup-empty">No previous IPL balls between these two — a first-time encounter.</div>
        )}
      </Accordion>

      <Accordion
        id="player"
        title="Player form"
        icon={<User size={12} />}
        summary={activePlayer?.name || 'Live'}
        openId={openId}
        setOpenId={setOpenId}
      >
        <div className="player-tabs">
          <button
            className={`player-tab${playerTab === 'striker' ? ' active' : ''}`}
            onClick={() => setPlayerTab('striker')}
          >
            {state.striker?.name?.split(' ').slice(-1)[0] || 'Striker'}
          </button>
          <button
            className={`player-tab${playerTab === 'non_striker' ? ' active' : ''}`}
            onClick={() => setPlayerTab('non_striker')}
          >
            {state.non_striker?.name?.split(' ').slice(-1)[0] || 'Non-striker'}
          </button>
          <button
            className={`player-tab${playerTab === 'bowler' ? ' active' : ''}`}
            onClick={() => setPlayerTab('bowler')}
          >
            {state.current_bowler?.name?.split(' ').slice(-1)[0] || 'Bowler'}
          </button>
        </div>
        <PlayerTab player={activePlayer} kind={playerTab === 'bowler' ? 'bowler' : 'batter'} />
      </Accordion>

      <Accordion
        id="pivots"
        title="Leverage pivots"
        icon={<Activity size={12} />}
        summary={`${state.momentum_events?.length || 0} recorded`}
        openId={openId}
        setOpenId={setOpenId}
      >
        {state.momentum_events && state.momentum_events.length > 0 ? (
          [...state.momentum_events].reverse().map((event, index) => (
            <div key={index} className="pivot-row">
              <span className="pivot-over">Ov {(event.over_num || 0) + 1}.{event.ball_num || 1}</span>
              <span className="pivot-text">{event.description}</span>
            </div>
          ))
        ) : (
          <span className="mini-empty">No high-leverage swings recorded yet.</span>
        )}
      </Accordion>
    </>
  );
}

```

## `frontend/src/components/BroadcastBar.jsx`

```jsx
import React from 'react';
import { Aperture, ArrowLeft } from 'lucide-react';
import { shortTeam } from '../lib/matchView';

export default function BroadcastBar({ state, match, onBack }) {
  const team1 = match?.team1 || state?.team1 || state?.batting_team || '';
  const team2 = match?.team2 || state?.team2 || state?.bowling_team || '';
  const season = match?.season || state?.season || '';
  const venue = match?.venue || state?.venue || '';
  const stage = match?.stage || '';

  const title = team1 && team2
    ? `${shortTeam(team1)} vs ${shortTeam(team2)}`
    : state
      ? `${shortTeam(state.batting_team)} vs ${shortTeam(state.bowling_team)}`
      : 'Loading match…';

  const metaParts = [];
  if (season) metaParts.push(`IPL ${season}`);
  if (stage) metaParts.push(stage);
  if (venue) metaParts.push(venue.split(',')[0]);

  return (
    <header className="broadcast-bar">
      <button
        type="button"
        className="bar-back"
        onClick={onBack}
        aria-label="Back to the match library"
        title="Back to library"
      >
        <ArrowLeft size={16} />
        <span>Library</span>
      </button>

      <span className="bar-divider" />

      <div className="brand">
        <Aperture size={18} className="brand-icon" aria-hidden="true" />
        <span className="brand-wordmark">MatchLens</span>
      </div>

      <span className="bar-divider" />

      <div className="match-ident">
        <span className="match-title" title={`${team1} vs ${team2}`}>
          {title}
          {stage && stage.toLowerCase() === 'final' && (
            <span className="match-stage">Final</span>
          )}
        </span>
        <span className="match-meta">{metaParts.join(' · ') || 'Simulated replay'}</span>
      </div>

      <span className="bar-spacer" />

      <div className="bar-right">
        <span className="bar-sim">
          <span className="pulse-dot" />
          Simulated replay
        </span>
      </div>
    </header>
  );
}

```

## `frontend/src/components/BroadcastStage.jsx`

```jsx
import React from 'react';
import { Play } from 'lucide-react';
import ScoreBug from './ScoreBug';
import YouTubeFeed from './YouTubeFeed';
import { shortTeam } from '../lib/matchView';
import IndependentHighlightsStage from './IndependentHighlightsStage';

function StandbySlate() {
  return (
    <div className="standby-slate">
      <div className="standby-center">
        <span className="standby-title">MATCHLENS</span>
        <span className="standby-sub">Simulated broadcast · standby feed</span>
      </div>
    </div>
  );
}

export default function BroadcastStage({
  state,
  videoRef,
  isPlaying,
  onTogglePlay,
  onLoadedMetadata,
  onVideoError,
  videoFailed,
  youtubeRef,
  youtubeVideoId,
  youtubeStatus,
  onYouTubeReady,
  onYouTubeError,
  onYouTubeEnded,
  highlightClipOpen,
}) {
  if (String(state?.match_id) === '1529297') {
    return <IndependentHighlightsStage state={state} clipOpen={highlightClipOpen} />;
  }
  const youtubeActive = youtubeStatus === 'ready';
  const standby = videoFailed && !youtubeActive;

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onTogglePlay();
    }
  };

  return (
    <div
      className="video-frame"
      onClick={onTogglePlay}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={isPlaying ? 'Pause the simulated broadcast' : 'Play the simulated broadcast'}
    >
      {youtubeVideoId && (
        <YouTubeFeed
          ref={youtubeRef}
          videoId={youtubeVideoId}
          onReady={onYouTubeReady}
          onError={onYouTubeError}
          onEnded={onYouTubeEnded}
        />
      )}

      {standby ? (
        <StandbySlate />
      ) : (
        <video
          ref={videoRef}
          className={`broadcast-video${youtubeActive ? ' is-hidden' : ''}`}
          src="/broadcast/cricket-action.webm"
          muted
          loop
          playsInline
          preload="auto"
          onLoadedMetadata={onLoadedMetadata}
          onError={onVideoError}
        />
      )}

      <div className="stage-click-catcher" aria-hidden="true" />
      <div className="stage-scrim" />

      <div className="stage-top">
        <div className="stage-badges">
          <span className="stage-chip live">
            <span className="pulse-dot" />
            Simulated live
          </span>
          {state && (
            <span className="stage-chip">
              {shortTeam(state.batting_team)} v {shortTeam(state.bowling_team)}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
          <span className="stage-chip">
            {youtubeActive ? 'Highlights feed' : youtubeStatus === 'loading' ? 'Loading highlights' : standby ? 'Standby feed' : 'Broadcast feed'}
          </span>
          {youtubeActive ? (
            <span className="stage-credit">Highlights: CricTag · YouTube</span>
          ) : (
            !standby && <span className="stage-credit">Footage: Acabashi · CC BY-SA 4.0</span>
          )}
        </div>
      </div>

      {state && <ScoreBug state={state} />}

      {!isPlaying && (
        <div className="stage-paused">
          <Play size={12} />
          Paused · click to resume
        </div>
      )}

    </div>
  );
}

```

## `frontend/src/components/CatchUpCard.jsx`

```jsx
import React, { useState } from 'react';
import { highlightForMoment } from '../lib/highlightClips';
import {
  Sparkles,
  RefreshCw,
  Flame,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Clock3,
} from 'lucide-react';

// Adaptive AI Match Catch-Up: one card that covers the three capabilities.
// "Up to speed" summarises the whole match so far, "Since checked" summarises
// only the missed window. Turning-point navigation behavior is deferred.
const MODES = [
  { id: 'since_last_checked', label: 'What I missed' },
  { id: 'get_me_up_to_speed', label: 'Full match so far' },
];

function pressureLine(point) {
  const before = point.event?.score_before?.pressure_index;
  const after = point.event?.score_after?.pressure_index;
  if (before == null || after == null) return '';
  return `pressure ${before} → ${after}`;
}

export default function CatchUpCard({
  state,
  card,
  mode,
  onModeChange,
  isLoading,
  error,
  onRefresh,
  onRecapFromCheckpoint,
  checkpoints,
  onWatchHighlight,
  onSaveCheckpoint,
  isSavingCheckpoint,
}) {
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  // Front-end only: the navigate button highlights a moment in this card. It
  // deliberately does not move the replay, so the demo needs no extra backend
  // call per highlight.
  const [spotlight, setSpotlight] = useState(null);

  if (!state) return null;

  const latestCheckpoint = Array.isArray(checkpoints) && checkpoints.length > 0
    ? checkpoints[0]
    : null;
  const narrative = card?.narrative;
  const summary = narrative?.summary || '';
  const clampable = summary.length > 190;
  const turningPoints = card?.turning_points || [];
  const progression = narrative?.progression || [];

  return (
    <div className="section catchup-card">
      <div className="section-head">
        <span className="section-label accent">
          <Sparkles size={11} /> Adaptive catch-up
        </span>
        <button
          className="section-action"
          onClick={onRefresh}
          disabled={isLoading}
          title="Rebuild this catch-up from the current replay position"
        >
          <RefreshCw size={11} className={isLoading ? 'spin' : ''} />
          {isLoading ? 'Reading' : 'Refresh'}
        </button>
      </div>

      <div className="catchup-seg" role="tablist" aria-label="Catch-up capability">
        {MODES.map((option) => (
          <button
            key={option.id}
            role="tab"
            aria-selected={mode === option.id}
            disabled={isLoading || (option.id === 'since_last_checked' && !latestCheckpoint)}
            className={mode === option.id ? 'active' : ''}
            onClick={() => onModeChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {error && <div className="mini-empty">{error}</div>}

      {!card && isLoading && (
        <div className="mini-empty">Reading your selected interval…</div>
      )}

      {!card && !isLoading && !error && (
        <div className="catchup-idle">
          <div className="mini-empty">
            {latestCheckpoint && mode === 'since_last_checked'
              ? `You watched through innings ${latestCheckpoint.innings}, ${latestCheckpoint.position}. Catch up only on what happened after that.`
              : 'Get the full match story so far. Save a checkpoint when you finish watching to personalize your next recap.'}
          </div>
          <button className="checkpoint-btn" onClick={onRefresh} disabled={isLoading}>
            <Sparkles size={11} /> {mode === 'since_last_checked' ? 'Catch me up on what I missed' : 'Summarize full match so far'}
          </button>
        </div>
      )}

      {card && (
        <>
          {card.window && (
            <div className="catchup-window">
              <Clock3 size={10} />
              <span>
                {card.window.from_label} <ChevronRight size={9} /> {card.window.to_label}
              </span>
              <span className="catchup-window-count">
                {card.window.deliveries_covered} deliveries
              </span>
            </div>
          )}

          <div className="catchup-scope">
            {card.mode === 'since_last_checked' ? 'Your missed interval' : 'Full match so far'}
            {isLoading ? ' · Updating' : ' · Saved briefing; refresh to include new play'}
          </div>
          {card.checkpoint && !card.window?.is_empty && card.window?.from_index > 0 && (
            <div className="catchup-scope">
              Resumed from your checkpoint at {card.checkpoint.position}: the first{' '}
              {card.window.from_index} deliveries are skipped.
            </div>
          )}

          {narrative?.headline && (
            <div className="catchup-headline">{narrative.headline}</div>
          )}

          {summary && (
            <p className={`catchup-story${clampable && !summaryExpanded ? ' clamped' : ''}`}>
              {summary}
            </p>
          )}
          {clampable && (
            <button className="story-toggle" onClick={() => setSummaryExpanded((value) => !value)}>
              {summaryExpanded ? (
                <>Show less <ChevronUp size={11} style={{ verticalAlign: 'middle' }} /></>
              ) : (
                <>More <ChevronDown size={11} style={{ verticalAlign: 'middle' }} /></>
              )}
            </button>
          )}

          {progression.length > 0 && (
            <ul className="catchup-bullets">
              {progression.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          )}

          {narrative?.tactical_note && (
            <div className="catchup-tactic">{narrative.tactical_note}</div>
          )}

          {card.note && <div className="catchup-note">{card.note}</div>}
          {card.validation?.issues?.length > 0 && (
            <div className="catchup-note">
              Guardrail: {card.validation.issues[0]}
            </div>
          )}

          <div className="catchup-meta">
            <span className={`src-badge ${card.validation?.source || ''}`}>
              {card.validation?.source === 'gemini' ? 'Gemini' : 'Verified facts'}
            </span>
            <span>
              {isLoading ? 'Updating…' : `${card.latency_ms} ms`}
            </span>
          </div>

          {turningPoints.length > 0 && (
            <div className="tp-block">
              <div className="tp-title">
                <Flame size={10} style={{ verticalAlign: 'middle', color: '#fbbf24' }} /> Turning
                point explorer
              </div>
              {turningPoints.map((point) => (
                <div
                  className={`tp-item${spotlight === point.event.event_id ? ' spotlight' : ''}`}
                  key={point.event.event_id}
                >
                  <div className="tp-top">
                    <span className={`tp-badge${point.event.impact >= 70 ? ' hot' : ''}`}>
                      {point.event.impact_label}
                    </span>
                    <span className="tp-label">{point.event.label}</span>
                  </div>
                  <div className="tp-stats">
                    <span>
                      {point.event.score_before.batting_team?.split(' ')[0]}{' '}
                      {point.event.score_before.runs}/{point.event.score_before.wickets}
                    </span>
                    <ChevronRight size={10} />
                    <span>
                      {point.event.score_after.runs}/{point.event.score_after.wickets}
                    </span>
                    <span className="tp-delta">{pressureLine(point)}</span>
                  </div>
                  {point.why_it_mattered && (
                    <p className="tp-why">{point.why_it_mattered}</p>
                  )}
                  {highlightForMoment(card.match_id, point.event) ? (
                    <button className="checkpoint-btn" onClick={() =>
                      onWatchHighlight?.(highlightForMoment(card.match_id, point.event))}>
                      Watch highlight
                    </button>
                  ) : String(card.match_id) === '1529297' ? (
                    <span className="catchup-note">No highlight mapped for this moment</span>
                  ) : null}
                  <button
                    className={`tp-jump${spotlight === point.event.event_id ? ' active' : ''}`}
                    onClick={() =>
                      setSpotlight((current) =>
                        current === point.event.event_id ? null : point.event.event_id
                      )
                    }
                    title="Marks this moment in the card; does not seek the match replay. Use Watch highlight for a mapped clip."
                  >
                    <ChevronRight size={10} />
                    {spotlight === point.event.event_id ? 'Marked' : 'Mark moment'} · Over{' '}
                    {point.navigation.over + 1}.{point.navigation.ball}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="catchup-actions">
        <button
          className="checkpoint-btn recap"
          onClick={onRecapFromCheckpoint}
          disabled={isLoading || !latestCheckpoint}
          title={
            latestCheckpoint
              ? `Summarise only what happened after ${latestCheckpoint.position}. Earlier overs stay out of the summary.`
              : 'Save a checkpoint first, then recap from it to the current replay position.'
          }
        >
          <Sparkles size={11} />
          {latestCheckpoint
            ? `What I missed since ${latestCheckpoint.overs_completed.toFixed(1)} ov · innings ${latestCheckpoint.innings}`
            : 'Recap from checkpoint'}
        </button>
        <button
          className="checkpoint-btn"
          onClick={onSaveCheckpoint}
          disabled={isSavingCheckpoint || !state}
          title="Save this replay position as my viewing checkpoint"
        >
          {isSavingCheckpoint ? 'Saving…' : 'I watched through here — save checkpoint'}
        </button>
        {latestCheckpoint && (
          <span className="checkpoint-note">
            Saved {latestCheckpoint.position} · Over {latestCheckpoint.over_num + 1}.
            {latestCheckpoint.ball_num}
          </span>
        )}
      </div>
    </div>
  );
}

```

## `frontend/src/components/CompanionPanel.jsx`

```jsx
import React from 'react';
import { ChevronsRight, ChevronLeft, Zap, BarChart3 } from 'lucide-react';
import NormalFeed from './NormalFeed';
import AnalystFeed from './AnalystFeed';
import CatchUpCard from './CatchUpCard';
import { equationText, oversLabel, shortTeam } from '../lib/matchView';

export default function CompanionPanel({
  state,
  mode,
  setMode,
  collapsed,
  onToggleCollapse,
  catchup,
  isCatchupLoading,
  onRefreshCatchup,
  matchTwin,
  h2h,
  recentDeliveries,
  onSelectMoment,
  catchUp,
}) {
  if (collapsed) {
    return (
      <aside className="companion collapsed" aria-label="MatchLens companion, collapsed">
        <button className="companion-tab" onClick={onToggleCollapse} title="Expand the MatchLens companion">
          <span className="pulse-dot" />
          <span className="companion-tab-score">
            {state ? `${state.runs}/${state.wickets}` : ''}
          </span>
          <span className="companion-tab-overs">
            {state ? `${oversLabel(state.overs_completed)} ov` : ''}
          </span>
          <ChevronLeft size={14} />
        </button>
      </aside>
    );
  }

  const status = state
    ? `${shortTeam(state.batting_team)} ${state.runs}/${state.wickets} · ${equationText(state)}`
    : 'Connecting to the replay feed…';

  return (
    <aside className="companion" aria-label="MatchLens companion">
      <div className="companion-head">
        <div style={{ minWidth: 0 }}>
          <div className="companion-title">
            <span className="dot" />
            Match companion
          </div>
          <div className="companion-sub" title={status}>{status}</div>
        </div>
        <button className="companion-collapse" onClick={onToggleCollapse} title="Collapse the companion">
          <ChevronsRight size={15} />
        </button>
      </div>

      <div className="mode-switch" role="tablist" aria-label="Companion mode">
        <button
          role="tab"
          aria-selected={mode === 'normal'}
          className={mode === 'normal' ? 'active' : ''}
          onClick={() => setMode('normal')}
        >
          <Zap size={12} />
          Normal
        </button>
        <button
          role="tab"
          aria-selected={mode === 'analyst'}
          className={mode === 'analyst' ? 'active' : ''}
          onClick={() => setMode('analyst')}
        >
          <BarChart3 size={12} />
          Analyst
        </button>
      </div>

      <div className="companion-body">
        {mode === 'normal' ? (
          <>
            <CatchUpCard state={state} {...catchUp} />
            <details onToggle={(event) => {
              if (event.currentTarget.open && !catchup && !isCatchupLoading) onRefreshCatchup();
            }}>
              <summary className="checkpoint-btn">Optional full-match companion</summary>
            <NormalFeed
              state={state}
              catchup={catchup}
              isCatchupLoading={isCatchupLoading}
              onRefreshCatchup={onRefreshCatchup}
              recentDeliveries={recentDeliveries}
              onSelectMoment={onSelectMoment}
            />
            </details>
          </>
        ) : (
          <AnalystFeed state={state} matchTwin={matchTwin} h2h={h2h} />
        )}
      </div>
    </aside>
  );
}

```

## `frontend/src/components/HighlightPlayer.jsx`

```jsx
import React, { useEffect, useRef, useState } from 'react';
import { apiTarget } from '../services/api';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export default function HighlightPlayer({ clip, onClose }) {
  const dialogRef = useRef(null);
  const videoRef = useRef(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    dialogRef.current?.showModal();
    return () => { dialogRef.current?.close(); };
  }, []);

  const startClip = () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = clip.start;
    video.play().catch(() => {}); // Native controls remain available if autoplay is blocked.
  };

  return (
    <dialog ref={dialogRef} className="highlight-dialog" aria-labelledby="highlight-title"
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation(); }}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="highlight-head">
        <h2 id="highlight-title">{clip.title}</h2>
        <button className="checkpoint-btn" onClick={onClose}>Close highlight</button>
      </div>
      <p>Match highlights · {clock(clip.start)}–{clock(clip.end)} · Transcript-mapped timing</p>
      <p>This clip plays independently. Your match position and checkpoint stay where they are.</p>
      <video ref={videoRef} controls playsInline preload="metadata"
        src={`${apiTarget()}/api/media/highlights/1529297.mp4`}
        onLoadedMetadata={startClip} onError={() => setError(true)}
        onTimeUpdate={() => {
          if (videoRef.current?.currentTime >= clip.end) videoRef.current.pause();
        }} />
      {error && <p role="alert">Highlights are unavailable. Check that the local video file is present and the backend is running.</p>}
      <button className="checkpoint-btn" disabled={error} onClick={startClip}>Replay this highlight</button>
    </dialog>
  );
}

```

## `frontend/src/components/IndependentHighlightsStage.jsx`

```jsx
import React, { useEffect, useRef, useState } from 'react';
import { apiTarget } from '../services/api';
import { shortTeam } from '../lib/matchView';

// Deliberately owns its media ref: replay transport must never seek this video.
export default function IndependentHighlightsStage({ state, clipOpen }) {
  const mediaRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (clipOpen) mediaRef.current?.pause();
  }, [clipOpen]);

  return (
    <div className="independent-highlights-stage">
      <div className="independent-highlights-head">
        <strong>RCB vs MI · Match highlights</strong>
        <span>Independent video controls</span>
      </div>
      <video ref={mediaRef} controls playsInline preload="metadata"
        aria-label="RCB vs MI 2026 highlights video"
        src={`${apiTarget()}/api/media/highlights/1529297.mp4`}
        onError={() => setFailed(true)} />
      {failed && <p role="alert">The RCB–MI highlights could not load. Check the local video file and restart the backend.</p>}
      <p>Use Watch highlight on a mapped key moment to open its clip. Match replay controls below operate separately.</p>
      <div className="independent-tracker-score" aria-label="Independent match tracker score">
        <span>Match tracker</span>
        <strong>{shortTeam(state.batting_team)} {state.runs}/{state.wickets}</strong>
        <span>{Number(state.overs_completed).toFixed(1)} ov</span>
        {state.status === 'COMPLETED' ? <span>{state.winner} won</span> :
          state.runs_needed != null && <span>Need {state.runs_needed} off {state.balls_remaining} balls</span>}
      </div>
    </div>
  );
}

```

## `frontend/src/components/Library.jsx`

```jsx
import React, { useMemo, useState } from 'react';
import {
  Aperture,
  CalendarDays,
  ChevronRight,
  Clapperboard,
  Play,
  Search,
  Users,
  X,
} from 'lucide-react';
import { shortTeam } from '../lib/matchView';
import { teamAccent, teamStyle } from '../lib/teamColors';

const RESULT_PAGE_SIZE = 36;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatDate(value = '') {
  const [year, month, day] = String(value).split('-');
  if (!year || !month || !day) return value || 'Date unavailable';
  return `${Number(day)} ${MONTHS[Number(month) - 1] || month} ${year}`;
}

function shortVenue(venue = '') {
  return venue.split(',')[0] || 'Venue unavailable';
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function MatchCard({ match, onOpen, busy }) {
  return (
    <article className="match-card" style={teamStyle(match.team1, match.team2)}>
      <button
        type="button"
        className="match-card-hit"
        onClick={() => onOpen(match)}
        disabled={busy}
        aria-label={`Watch replay: ${match.team1} versus ${match.team2}, ${match.season}`}
      >
        <span className="match-card-art" aria-hidden="true">
          <span className="match-card-code">{shortTeam(match.team1)}</span>
          <span className="match-card-vs">vs</span>
          <span className="match-card-code">{shortTeam(match.team2)}</span>
          <span className="match-card-play">
            <Play size={15} fill="currentColor" />
          </span>
        </span>
        <span className="match-card-body">
          <span className="match-card-teams">
            {match.team1}
            <em>v</em>
            {match.team2}
          </span>
          <span className="match-card-meta">
            <span>{match.season}</span>
            {match.stage && <span className="match-card-stage">{match.stage}</span>}
            <span>{formatDate(match.match_date)}</span>
          </span>
          <span className="match-card-venue">{shortVenue(match.venue)}</span>
        </span>
      </button>
      {busy && <span className="match-card-busy">Opening replay…</span>}
    </article>
  );
}

function Hero({ match, onOpen, busy }) {
  return (
    <section className="library-hero" style={teamStyle(match.team1, match.team2)}>
      <div className="hero-art" aria-hidden="true">
        <span className="hero-code hero-code-a">{shortTeam(match.team1)}</span>
        <span className="hero-code hero-code-b">{shortTeam(match.team2)}</span>
        <span className="hero-lens">
          <Aperture size={210} strokeWidth={0.55} />
        </span>
      </div>

      <div className="hero-content">
        <span className="hero-kicker">
          <span className="pulse-dot" />
          Featured replay{match.stage ? ` · ${match.stage}` : ''}
        </span>
        <h1 className="hero-title">
          {match.team1}
          <span className="hero-vs">vs</span>
          {match.team2}
        </h1>
        <p className="hero-meta">
          {match.season} season · {formatDate(match.match_date)} · {shortVenue(match.venue)}
        </p>
        <p className="hero-line">
          Ball-by-ball replay with a live Normal catch-up and an Analyst rail. Inspect any
          delivery without leaving the broadcast.
        </p>
        <div className="hero-actions">
          <button type="button" className="hero-cta" onClick={() => onOpen(match)} disabled={busy}>
            <Play size={16} fill="currentColor" />
            {busy ? 'Opening replay…' : 'Watch replay'}
          </button>
          <span className="hero-source">Replay verified · simulated feed</span>
        </div>
      </div>
    </section>
  );
}

function Shelf({ id, title, subtitle, matches, onOpen, openingMatchId }) {
  if (!matches.length) return null;
  return (
    <section className="shelf" id={`shelf-${id}`}>
      <div className="shelf-head">
        <div>
          <h2 className="shelf-title">{title}</h2>
          <p className="shelf-sub">{subtitle}</p>
        </div>
        <span className="shelf-count">{matches.length} replays</span>
      </div>
      <div className="shelf-row">
        {matches.map((match) => (
          <MatchCard
            key={match.match_id}
            match={match}
            onOpen={onOpen}
            busy={String(openingMatchId) === match.match_id}
          />
        ))}
      </div>
    </section>
  );
}

function LibrarySkeleton() {
  return (
    <div className="library-loading" role="status" aria-live="polite">
      <div className="skeleton skeleton-hero" />
      {[0, 1].map((row) => (
        <div className="skeleton-row" key={row}>
          <div className="skeleton skeleton-heading" />
          <div className="skeleton-cards">
            {[0, 1, 2, 3].map((card) => (
              <div className="skeleton skeleton-card" key={card} />
            ))}
          </div>
        </div>
      ))}
      <span className="library-loading-label">Loading the replay library…</span>
    </div>
  );
}

export default function Library({
  library,
  isLoading,
  error,
  onRetry,
  onOpenMatch,
  openingMatchId,
}) {
  const [query, setQuery] = useState('');
  const [season, setSeason] = useState('all');
  const [team, setTeam] = useState(null);
  const [visible, setVisible] = useState(RESULT_PAGE_SIZE);

  const catalog = useMemo(() => library?.catalog || [], [library]);
  const collections = library?.collections || [];
  const teams = library?.teams || [];
  const seasons = library?.seasons || [];

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return catalog.filter((match) => {
      if (season !== 'all' && match.season !== season) return false;
      if (team && match.team1 !== team && match.team2 !== team) return false;
      if (!needle) return true;
      const haystack = [
        match.team1,
        match.team2,
        shortTeam(match.team1),
        shortTeam(match.team2),
        match.venue,
        match.city,
        match.season,
        match.stage,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [catalog, query, season, team]);

  const hasFilters = Boolean(query.trim()) || season !== 'all' || Boolean(team);

  const resetPaging = () => setVisible(RESULT_PAGE_SIZE);

  // Team chips sit far down the page; bring the filtered results into view.
  const scrollToResults = () => {
    if (typeof window === 'undefined' || window.scrollY === 0) return;
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  const scrollToSection = (id) => {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const clearFilters = () => {
    setQuery('');
    setSeason('all');
    setTeam(null);
    resetPaging();
  };

  const featured = library?.featured;

  return (
    <div className="library-shell">
      <header className="library-nav">
        <div className="library-brand">
          <Aperture size={22} className="brand-icon" aria-hidden="true" />
          <span className="brand-wordmark">MatchLens</span>
          <span className="library-tagline">See beyond the score.</span>
        </div>

        <nav className="library-links" aria-label="Library sections">
          <button type="button" onClick={() => scrollToSection('shelf-finals')}>
            Finals
          </button>
          <button type="button" onClick={() => scrollToSection('shelf-chases')}>
            Close chases
          </button>
          <button type="button" onClick={() => scrollToSection('shelf-recent')}>
            Recent
          </button>
          <button type="button" onClick={() => scrollToSection('team-browse')}>
            Teams
          </button>
        </nav>

        <div className="library-tools">
          <div className="search-field">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                resetPaging();
              }}
              placeholder="Search teams, venues, seasons"
              aria-label="Search replays"
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  setQuery('');
                  resetPaging();
                }}
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <label className="season-field">
            <CalendarDays size={14} aria-hidden="true" />
            <select
              value={season}
              onChange={(event) => {
                setSeason(event.target.value);
                resetPaging();
              }}
              aria-label="Filter by season"
            >
              <option value="all">All seasons</option>
              {seasons.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {error && (
        <div className="connection-banner library-banner" role="alert">
          <div className="connection-banner-text">
            <strong>Replay library unavailable</strong>
            <span>{error}</span>
          </div>
          <button type="button" className="connection-retry" onClick={onRetry} disabled={isLoading}>
            {isLoading ? 'Loading…' : 'Retry'}
          </button>
        </div>
      )}

      {isLoading && !library && <LibrarySkeleton />}

      {library && (
        <main className="library-main">
          {hasFilters ? (
            <section className="library-results" aria-live="polite">
              <div className="results-head">
                <div>
                  <h2 className="results-title">
                    {team ? team : query.trim() ? `Results for “${query.trim()}”` : 'Replay library'}
                  </h2>
                  <p className="results-sub">
                    {filtered.length} replay-verified {filtered.length === 1 ? 'match' : 'matches'}
                    {season !== 'all' ? ` · IPL ${season}` : ''}
                  </p>
                </div>
                <button type="button" className="results-clear" onClick={clearFilters}>
                  Clear filters
                  <X size={13} />
                </button>
              </div>

              {filtered.length === 0 ? (
                <div className="results-empty">
                  <Clapperboard size={22} aria-hidden="true" />
                  <p>No replay-verified match matches these filters.</p>
                  <button type="button" className="results-clear" onClick={clearFilters}>
                    Reset search
                  </button>
                </div>
              ) : (
                <>
                  <div className="results-grid">
                    {filtered.slice(0, visible).map((match) => (
                      <MatchCard
                        key={match.match_id}
                        match={match}
                        onOpen={onOpenMatch}
                        busy={String(openingMatchId) === match.match_id}
                      />
                    ))}
                  </div>
                  {filtered.length > visible && (
                    <button
                      type="button"
                      className="results-more"
                      onClick={() => setVisible((value) => value + RESULT_PAGE_SIZE)}
                    >
                      Show more replays
                      <ChevronRight size={14} />
                    </button>
                  )}
                </>
              )}
            </section>
          ) : (
            <>
              {featured && (
                <Hero
                  match={featured}
                  onOpen={onOpenMatch}
                  busy={String(openingMatchId) === featured.match_id}
                />
              )}

              {collections.map((collection) => (
                <Shelf
                  key={collection.id}
                  id={collection.id}
                  title={collection.title}
                  subtitle={collection.subtitle}
                  matches={collection.matches}
                  onOpen={onOpenMatch}
                  openingMatchId={openingMatchId}
                />
              ))}

              <section className="team-browse" id="team-browse">
                <div className="shelf-head">
                  <div>
                    <h2 className="shelf-title">
                      <Users size={16} aria-hidden="true" />
                      Browse by team
                    </h2>
                    <p className="shelf-sub">
                      Every franchise with a replay in the archive
                    </p>
                  </div>
                  {team && (
                    <button
                      type="button"
                      className="results-clear"
                      onClick={() => {
                        setTeam(null);
                        resetPaging();
                        scrollToResults();
                      }}
                    >
                      Clear team
                      <X size={13} />
                    </button>
                  )}
                </div>
                <div className="team-grid">
                  {teams.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      className={`team-chip${team === item.name ? ' active' : ''}`}
                      style={{ '--team': teamAccent(item.name) }}
                      onClick={() => {
                        setTeam(item.name);
                        resetPaging();
                        scrollToResults();
                      }}
                      aria-pressed={team === item.name}
                    >
                      <span className="team-chip-dot" aria-hidden="true" />
                      <span className="team-chip-name">{item.name}</span>
                      <span className="team-chip-count">{item.matches}</span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}

          <footer className="library-footer">
            <span>
              {library.total_available.toLocaleString('en-IN')} replay-verified matches · ball-by-ball
              archive
            </span>
            <span className="library-footer-dot" aria-hidden="true" />
            <span>Simulated replays, not live streaming</span>
          </footer>
        </main>
      )}
    </div>
  );
}

```

## `frontend/src/components/MomentInspector.jsx`

```jsx
import React, { useEffect, useRef, useState } from 'react';
import { highlightForMoment } from '../lib/highlightClips';
import { X, Sparkles, Zap, Activity } from 'lucide-react';
import { explainMoment, fetchHeadToHead } from '../services/api';
import { displayBall } from '../lib/matchView';

export default function MomentInspector({ moment, state, onClose, onWatchHighlight }) {
  const [explanation, setExplanation] = useState(null);
  const [h2h, setH2h] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    if (!moment) return;
    let cancelled = false;
    setIsLoading(true);
    setExplanation(null);
    setH2h(null);

    async function loadMomentContext() {
      const current = stateRef.current;
      const payload = {
        match_id: moment.match_id || current?.match_id,
        innings: moment.innings || current?.current_innings,
        over: moment.over,
        ball: moment.ball,
        legal_ball_num: moment.over * 6 + moment.ball,
        batter: moment.batter || current?.striker?.name || 'Batter',
        bowler: moment.bowler || current?.current_bowler?.name || 'Bowler',
        non_striker: current?.non_striker?.name || 'NonStriker',
        runs_batter: moment.runs_total || 0,
        runs_extras: 0,
        runs_total: moment.runs_total || 0,
        is_wicket: Boolean(moment.is_wicket),
        player_dismissed: moment.is_wicket ? moment.batter : '',
        dismissal_kind: moment.is_wicket ? 'caught' : '',
      };

      try {
        const [expRes, h2hRes] = await Promise.all([
          explainMoment(payload),
          fetchHeadToHead(payload.batter, payload.bowler),
        ]);
        if (cancelled) return;
        setExplanation(expRes);
        setH2h(h2hRes);
      } catch (err) {
        console.error('Error loading moment explanation:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    loadMomentContext();
    return () => {
      cancelled = true;
    };
  }, [moment]);

  useEffect(() => {
    if (!moment) return;
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [moment, onClose]);

  if (!moment) return null;

  const clip = highlightForMoment(state?.match_id,
    {...moment, innings: moment.innings || state?.current_innings});
  const chipClass = moment.is_wicket
    ? 'ball-chip ball-wicket'
    : moment.runs_total >= 6
    ? 'ball-chip ball-six'
    : moment.runs_total >= 4
    ? 'ball-chip ball-four'
    : 'ball-chip ball-run';

  return (
    <div className="moment-backdrop" onClick={onClose}>
      <aside className="moment-drawer" onClick={(e) => e.stopPropagation()} aria-label="Moment inspector">
        <div className="drawer-head">
          <span className="drawer-badge">
            <Sparkles size={11} /> Moment inspector
          </span>
          <button className="icon-btn" onClick={onClose} aria-label="Close the moment inspector">
            <X size={16} />
          </button>
        </div>

        <div className="drawer-identity">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span className="drawer-over">Over {moment.over + 1}.{moment.ball}</span>
            <span className={chipClass} style={{ width: 'auto', padding: '0.18rem 0.6rem', borderRadius: 999 }}>
              {displayBall(moment.ball_text || `${moment.runs_total} runs`)}
            </span>
          </div>
          <div className="drawer-matchup">
            <strong>{moment.bowler || 'Bowler'}</strong> to <strong>{moment.batter || 'Batter'}</strong>
            {moment.is_wicket && <span style={{ color: '#f87171' }}> · wicket</span>}
          </div>
        </div>

        {clip && <button className="checkpoint-btn" onClick={() => onWatchHighlight?.(clip)}>
          Watch highlight
        </button>}

        {isLoading ? (
          <div className="drawer-loading">Synthesising the moment…</div>
        ) : explanation ? (
          <>
            <div className="drawer-headline">{explanation.moment_headline}</div>

            <div className="drawer-block tactical">
              <div className="drawer-block-label">
                <Zap size={11} /> Bowler vs batter
              </div>
              <p>{explanation.tactical_context}</p>
            </div>

            <div className="drawer-block leverage">
              <div className="drawer-block-label">
                <Activity size={11} /> Leverage &amp; pressure
              </div>
              <p>{explanation.leverage_explanation}</p>
            </div>

            {explanation.historical_note && (
              <div className="drawer-note">{explanation.historical_note}</div>
            )}
          </>
        ) : (
          <div className="drawer-loading">No explanation available for this delivery.</div>
        )}

        {h2h && h2h.balls_faced > 0 && (
          <div className="drawer-h2h">
            <div className="drawer-h2h-title">Career head-to-head</div>
            <div className="drawer-h2h-row">
              <span>{h2h.runs_scored} runs off {h2h.balls_faced} balls</span>
              <span>Dismissals: <strong style={{ color: h2h.dismissals > 0 ? '#f87171' : '#34d399' }}>{h2h.dismissals}</strong></span>
              <span>SR: <strong style={{ color: '#7dd3fc' }}>{h2h.strike_rate}</strong></span>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

```

## `frontend/src/components/NormalFeed.jsx`

```jsx
import React, { useState } from 'react';
import { Clock3, RefreshCw, Flame, ChevronDown, ChevronUp } from 'lucide-react';
import {
  ballChipClass,
  displayBall,
  momentFromDelivery,
  shortTeam,
} from '../lib/matchView';

function buildInsight(state, recentDeliveries) {
  if (!state) return null;
  const window = [...(recentDeliveries || [])].slice(-3).reverse();
  const notable = window.find((d) => d.is_wicket || d.runs_total >= 4);
  if (notable) {
    if (notable.is_wicket) {
      return {
        tag: 'Wicket',
        title: `${notable.player_dismissed || notable.batter} falls${notable.dismissal_kind ? ` (${notable.dismissal_kind})` : ''}`,
        note: `${notable.bowler} to ${notable.batter}. ${shortTeam(state.batting_team)} ${state.runs}/${state.wickets}.`,
      };
    }
    if (notable.runs_total >= 6) {
      return {
        tag: 'Momentum',
        title: `${notable.batter} takes ${notable.bowler} for six`,
        note: `${shortTeam(state.batting_team)} ${state.runs}/${state.wickets} after ${state.overs_completed?.toFixed(1)} overs.`,
      };
    }
    return {
      tag: 'Boundary',
      title: `${notable.batter} finds the fence off ${notable.bowler}`,
      note: `${shortTeam(state.batting_team)} ${state.runs}/${state.wickets} after ${state.overs_completed?.toFixed(1)} overs.`,
    };
  }

  const events = state.momentum_events || [];
  const latest = events[events.length - 1];
  if (latest) {
    const eventOver = (latest.over_num || 0) + (latest.ball_num || 0) / 6;
    if ((state.overs_completed || 0) - eventOver <= 2) {
      return {
        tag: latest.swing_type ? latest.swing_type.replace('_', ' ') : 'Pressure',
        title: latest.description,
        note: `${shortTeam(state.batting_team)} ${state.runs}/${state.wickets} · RRR ${Number(state.rrr || 0).toFixed(2)}`,
      };
    }
  }
  return null;
}

export default function NormalFeed({
  state,
  catchup,
  isCatchupLoading,
  onRefreshCatchup,
  recentDeliveries,
  onSelectMoment,
}) {
  const [storyExpanded, setStoryExpanded] = useState(false);

  if (!state) {
    return <div className="mini-empty">Connecting to the live replay…</div>;
  }

  const insight = buildInsight(state, recentDeliveries);
  const showInsight =
    insight && insight.title.trim() !== (catchup?.turning_point || '').trim();
  const rolling = state.rolling_stats || {};
  const overs = (state.recent_overs || []).slice(-5);
  const currentOver = (state.recent_overs || [])[state.recent_overs.length - 1];
  const story = catchup?.story_so_far || '';
  const clampable = story.length > 130;

  return (
    <>
      <div className="section">
        <div className="section-head">
          <span className="section-label accent">
            <Clock3 size={11} /> Catch-up
          </span>
          <button
            className="section-action"
            onClick={onRefreshCatchup}
            disabled={isCatchupLoading}
            title="Refresh the match story"
          >
            <RefreshCw size={11} className={isCatchupLoading ? 'spin' : ''} />
            {isCatchupLoading ? 'Updating' : 'Refresh'}
          </button>
        </div>

        {catchup ? (
          <>              <div className="catchup-headline">{catchup.headline}</div>
            <p className={`catchup-story${clampable && !storyExpanded ? ' clamped' : ''}`}>{story}</p>
            {clampable && (
              <button className="story-toggle" onClick={() => setStoryExpanded((v) => !v)}>
                {storyExpanded ? (
                  <>Show less <ChevronUp size={11} style={{ verticalAlign: 'middle' }} /></>
                ) : (
                  <>More <ChevronDown size={11} style={{ verticalAlign: 'middle' }} /></>
                )}
              </button>
            )}
            {catchup.turning_point && (
              <div className="turning-line">
                <Flame size={12} color="#fbbf24" style={{ marginTop: 1, flexShrink: 0 }} />
                <span>
                  <span className="turning-label">Turning point · </span>
                  {catchup.turning_point}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="mini-empty">
            {isCatchupLoading ? 'Reading the match so far…' : 'Catch-up will appear once the feed is live.'}
          </div>
        )}
      </div>

      {showInsight && (
        <div className="insight-card">
          <div className="insight-tag">{insight.tag}</div>
          <div className="insight-title">{insight.title}</div>
          <div className="insight-note">{insight.note}</div>
        </div>
      )}

      <div className="section">
        <div className="section-head">
          <span className="section-label">Scoring pulse</span>
          <span className="pulse-summary">
            {rolling.last_5_overs_runs || 0} runs · {rolling.last_5_overs_wickets || 0} wkts
          </span>
        </div>

        <div className="pulse-bars">
          {overs.length > 0 ? (
            overs.map((ov) => {
              const height = Math.min(100, Math.max(8, ((ov.runs || 0) / 20) * 100));
              const high = ov.runs >= 12;
              const wicket = ov.wickets > 0;
              return (
                <div key={ov.over_num} className="pulse-bar-col" title={`Over ${ov.over_num + 1}: ${ov.runs} runs, ${ov.wickets} wickets`}>
                  <span className={`pulse-bar-value${wicket ? ' wicket' : high ? ' high' : ''}`}>
                    {ov.runs}
                    {wicket ? `·${ov.wickets}w` : ''}
                  </span>
                  <div className="pulse-track">
                    <div
                      className={`pulse-bar${wicket ? ' wicket' : high ? ' high' : ''}`}
                      style={{ height: `${height}%` }}
                    />
                  </div>
                  <span className="pulse-over-label">Ov {ov.over_num + 1}</span>
                </div>
              );
            })
          ) : (
            <span className="mini-empty">Waiting for completed overs…</span>
          )}
        </div>

        <div className="phase-row">
          <div className="phase-cell pp" title={`Powerplay: ${rolling.powerplay_runs || 0} runs, ${rolling.powerplay_wickets || 0} wickets`}>
            <span className="phase-name">Powerplay</span>
            <span className="phase-value">{rolling.powerplay_runs || 0}/{rolling.powerplay_wickets || 0}</span>
          </div>
          <div className="phase-cell mid" title={`Middle overs: ${rolling.middle_runs || 0} runs, ${rolling.middle_wickets || 0} wickets`}>
            <span className="phase-name">Middle</span>
            <span className="phase-value">{rolling.middle_runs || 0}/{rolling.middle_wickets || 0}</span>
          </div>
          <div className="phase-cell death" title={`Death overs: ${rolling.death_runs || 0} runs, ${rolling.death_wickets || 0} wickets`}>
            <span className="phase-name">Death</span>
            <span className="phase-value">{rolling.death_runs || 0}/{rolling.death_wickets || 0}</span>
          </div>
        </div>
      </div>

      <div className="section">
        <div className="section-head">
          <span className="section-label">
            {currentOver && currentOver.over_num === Math.floor(state.overs_completed || 0) ? 'This over' : 'Last over'}
          </span>
          <span className="pulse-summary">
            {currentOver ? `${currentOver.runs} runs · ${currentOver.bowler || 'Bowler'}` : 'Ready'}
          </span>
        </div>
        <div className="over-balls">
          {currentOver && currentOver.balls && currentOver.balls.length > 0 ? (
            currentOver.balls.map((ballText, index) => {
              const delivery = currentOver.deliveries && currentOver.deliveries[index];
              return (
                <button
                  key={index}
                  className={ballChipClass(ballText)}
                  onClick={() => onSelectMoment(momentFromDelivery(currentOver.over_num, index, ballText, delivery, state))}
                  title={`Inspect Over ${currentOver.over_num + 1}, Ball ${index + 1}`}
                >
                  {displayBall(ballText)}
                </button>
              );
            })
          ) : (
            <span className="mini-empty">The next over starts shortly.</span>
          )}
        </div>
      </div>
    </>
  );
}

```

## `frontend/src/components/ScoreBug.jsx`

```jsx
import React from 'react';
import {
  ballChipClass,
  chasePressure,
  displayBall,
  equationText,
  isChase,
  lastBalls,
  oversLabel,
  pressureLabel,
  shortTeam,
} from '../lib/matchView';

export default function ScoreBug({ state }) {
  if (!state) return null;

  const chase = isChase(state);
  const pressure = chasePressure(state);
  const balls = lastBalls(state, 6);
  const batting = shortTeam(state.batting_team);

  return (
    <div className="score-bug">
      <div className="bug-top">
        <span className="bug-team">{batting}</span>
        <span className="bug-score">
          {state.runs}/{state.wickets}
        </span>
        <span className="bug-overs">({oversLabel(state.overs_completed)} ov)</span>
      </div>

      <div className="bug-eq">{equationText(state)}</div>

      {state.status === 'COMPLETED' && state.winner && (
        <div className="bug-result">Match complete · {state.winner} won</div>
      )}

      {chase && pressure != null && (
        <div className="bug-win">
          <div className="bug-win-labels">
            <span className="bug-win-side">
              <strong>{pressure}</strong>/100 chase pressure
            </span>
            <span className="bug-win-side right">{pressureLabel(pressure)}</span>
          </div>
          <div
            className="bug-win-track"
            role="img"
            aria-label={`Chase pressure for ${batting} ${pressure} out of 100, ${pressureLabel(pressure)}. A heuristic index, not a win probability.`}
          >
            <span className="bug-win-fill bat" style={{ width: `${pressure}%` }} />
          </div>
        </div>
      )}

      {balls.length > 0 && (
        <div className="bug-balls">
          <span className="bug-balls-label">Last 6</span>
          {balls.map((b, i) => (
            <span key={`${b}-${i}`} className={`${ballChipClass(b)} small`}>
              {displayBall(b)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

```

## `frontend/src/components/Splash.jsx`

```jsx
import React, { useEffect, useState } from 'react';
import { Aperture } from 'lucide-react';

// A short, full-screen introduction. The caller keeps a session-level flag so
// this only runs once per app session, never when returning from a replay.
export default function Splash({ onDone }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fadeAt = reduced ? 220 : 1050;
    const total = reduced ? 420 : 1320;

    const fadeTimer = setTimeout(() => setLeaving(true), fadeAt);
    const doneTimer = setTimeout(onDone, total);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div
      className={`splash${leaving ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="MatchLens is starting. See beyond the score."
    >
      <div className="splash-grid" aria-hidden="true" />
      <div className="splash-glow" aria-hidden="true" />

      <div className="splash-mark" aria-hidden="true">
        <span className="splash-ring splash-ring-outer" />
        <span className="splash-ring splash-ring-inner" />
        <Aperture size={46} strokeWidth={1.3} className="splash-lens" />
      </div>

      <div className="splash-wordmark">
        Match<span>Lens</span>
      </div>
      <p className="splash-tagline">See beyond the score.</p>
    </div>
  );
}

```

## `frontend/src/components/TimelineScrubber.jsx`

```jsx
import React, { useEffect, useRef } from 'react';
import { ballChipClass, displayBall, momentFromDelivery } from '../lib/matchView';

export default function TimelineScrubber({ state, onSelectMoment }) {
  const scrollRef = useRef(null);
  const overCount = state?.recent_overs?.length || 0;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [overCount, state?.current_innings, state?.match_id]);

  if (!state || !state.recent_overs || state.recent_overs.length === 0) {
    return (
      <div className="timeline-strip">
        <div className="timeline-head">
          <span className="timeline-title">Ball timeline</span>
          <span className="timeline-hint">The replay starts tracking after the first over</span>
        </div>
        <div className="timeline-empty">Waiting for the first deliveries of the replay…</div>
      </div>
    );
  }

  const currentOver = Math.floor(state.overs_completed || 0);

  return (
    <div className="timeline-strip">
      <div className="timeline-head">
        <span className="timeline-title">Ball timeline</span>
        <span className="timeline-hint">Tap any delivery to inspect the moment</span>
        <span className="timeline-innings">Innings {state.current_innings}</span>
      </div>

      <div className="timeline-overs" ref={scrollRef}>
        {state.recent_overs.map((ov) => {
          const isCurrent = ov.over_num === currentOver;
          return (
            <div key={ov.over_num} className={`timeline-over${isCurrent ? ' current' : ''}`}>
              <div className="timeline-over-top">
                <span className="timeline-over-label">Ov {ov.over_num + 1}</span>
                <span className={`timeline-over-runs${ov.wickets > 0 ? ' has-wicket' : ''}`}>
                  {ov.runs} runs{ov.wickets > 0 ? ` · ${ov.wickets}w` : ''}
                </span>
              </div>
              <div className="timeline-balls">
                {(ov.balls || []).map((ballText, index) => {
                  const delivery = ov.deliveries && ov.deliveries[index];
                  return (
                    <button
                      key={index}
                      className={`${ballChipClass(ballText)} small`}
                      onClick={() => onSelectMoment(momentFromDelivery(ov.over_num, index, ballText, delivery, state))}
                      title={`Inspect Over ${ov.over_num + 1}, Ball ${index + 1}${ov.bowler ? ` · ${ov.bowler}` : ''}`}
                      aria-label={`Inspect over ${ov.over_num + 1} ball ${index + 1}, ${ballText} runs`}
                    >
                      {displayBall(ballText)}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

```

## `frontend/src/components/TransportBar.jsx`

```jsx
import React from 'react';
import { Play, Pause, SkipForward, FastForward, RotateCcw, Gauge } from 'lucide-react';

export default function TransportBar({
  isPlaying,
  speed,
  onPlay,
  onPause,
  onStep,
  onJump,
  onSpeedChange,
  onReset,
  independentVideo = false,
}) {
  return (
    <div className="transport">
      <button
        className={`transport-btn transport-primary${isPlaying ? ' is-pause' : ''}`}
        onClick={isPlaying ? onPause : onPlay}
        title={isPlaying ? 'Pause the replay' : 'Play the replay'}
      >
        {isPlaying ? <Pause size={13} /> : <Play size={13} />}
        {isPlaying ? 'Pause' : 'Play'}
      </button>

      <button className="transport-btn" onClick={onStep} title="Advance one ball">
        <SkipForward size={13} />
        Next ball
      </button>

      <button className="transport-btn transport-jump" onClick={() => onJump(14, 2)} title="Jump to the death overs">
        <FastForward size={13} />
        Ov 15
      </button>

      <span className="transport-divider" />

      <div className="speed-group" role="group" aria-label="Replay speed">
        {[1, 2, 5].map((s) => (
          <button
            key={s}
            className={`speed-pill${speed === s ? ' active' : ''}`}
            onClick={() => onSpeedChange(s)}
            title={`${s}x replay speed`}
          >
            {s}x
          </button>
        ))}
      </div>

      <button className="icon-btn" onClick={onReset} title="Reset the simulated match" aria-label="Reset match">
        <RotateCcw size={13} />
      </button>

      <div className="transport-meta">
        <span className={`sync-dot${speed > 2 ? ' offset' : ''}`} />
        {independentVideo ? 'Match tracker · video independent' : speed > 2 ? 'Video 2x · replay 5x' : 'Synced to replay'}
        <Gauge size={11} style={{ opacity: 0.5 }} />
      </div>
    </div>
  );
}

```

## `frontend/src/components/YouTubeFeed.jsx`

```jsx
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

let apiPromise = null;

function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') previousReady();
      resolve(window.YT);
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('The YouTube player could not be loaded.'));
      document.head.appendChild(script);
    }
  });

  return apiPromise;
}

const YouTubeFeed = forwardRef(function YouTubeFeed({ videoId, onReady, onError, onEnded }, ref) {
  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const callbacksRef = useRef({ onReady, onError, onEnded });
  const [status, setStatus] = useState('loading');

  callbacksRef.current = { onReady, onError, onEnded };

  useImperativeHandle(
    ref,
    () => ({
      play() {
        const player = playerRef.current;
        if (player && typeof player.playVideo === 'function') player.playVideo();
      },
      pause() {
        const player = playerRef.current;
        if (player && typeof player.pauseVideo === 'function') player.pauseVideo();
      },
      seek(fraction) {
        const player = playerRef.current;
        if (!player || typeof player.getDuration !== 'function') return;
        const duration = player.getDuration();
        if (!Number.isFinite(duration) || duration <= 0) return;
        const target = Math.max(0, Math.min(0.98, fraction)) * duration;
        player.seekTo(target, true);
      },
      setRate(rate) {
        const player = playerRef.current;
        if (player && typeof player.setPlaybackRate === 'function') {
          player.setPlaybackRate(Math.min(rate, 2));
        }
      },
    }),
    []
  );

  useEffect(() => {
    let cancelled = false;
    let mount = null;
    let player = null;

    setStatus('loading');

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;

        mount = document.createElement('div');
        mount.className = 'youtube-player-mount';
        hostRef.current.appendChild(mount);

        player = new YT.Player(mount, {
          videoId,
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            mute: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              playerRef.current = event.target;
              setStatus('ready');
              callbacksRef.current.onReady?.(event.target);
            },
            onError: (event) => {
              if (cancelled) return;
              setStatus('error');
              callbacksRef.current.onError?.(event.data);
            },
            onStateChange: (event) => {
              if (event.data === YT.PlayerState.ENDED) callbacksRef.current.onEnded?.();
            },
          },
        });

        playerRef.current = player;
      })
      .catch((error) => {
        if (cancelled) return;
        setStatus('error');
        callbacksRef.current.onError?.(error);
      });

    return () => {
      cancelled = true;
      playerRef.current = null;
      try {
        player?.destroy?.();
      } catch {
        // The API may already have torn the frame down.
      }
      mount?.remove();
    };
  }, [videoId]);

  return <div ref={hostRef} className="youtube-host" data-status={status} aria-hidden="true" />;
});

export default YouTubeFeed;

```

