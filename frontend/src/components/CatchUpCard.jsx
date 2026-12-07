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

      <button className="checkpoint-btn recap" onClick={onRefresh} disabled={isLoading}>
        <RefreshCw size={11} className={isLoading ? 'spin' : ''} />
        {isLoading ? 'Building catch-up…' : card ? 'Update catch-up' : mode === 'since_last_checked' ? 'Catch up on what I missed' : 'Summarize full match so far'}
      </button>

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
            {isLoading ? ' · Updating' : ' · Saved briefing; update to include new play'}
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

          {(progression.length > 0 || narrative?.tactical_note) && (
            <details>
              <summary className="story-toggle">More match context</summary>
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

            </details>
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
                    {spotlight === point.event.event_id ? 'Marked' : 'Mark moment'} · {' '}
                    {point.event.position_label || `${point.event.score_after.overs} ov`}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="catchup-actions">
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
            Saved innings {latestCheckpoint.innings} · {latestCheckpoint.position}
          </span>
        )}
      </div>
    </div>
  );
}
