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
  BookmarkPlus,
  Check,
  ArrowRight,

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
  saveDisabled = false,
  variant = 'default',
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
  const lens = variant === 'lens';



  return (

    <div className={`section catchup-card${lens ? ' catchup-lens' : ''}`} aria-busy={Boolean(isLoading)}>

      <div className="section-head">

        <span className="section-label accent">

          <Sparkles size={lens ? 16 : 11} aria-hidden="true" /> Adaptive catch-up

        </span>

      </div>



      <div className="catchup-seg" role="tablist" aria-label="Catch-up capability">

        {MODES.map((option) => (

          <button

            key={option.id}

            role="tab"

            aria-selected={mode === option.id}

            disabled={isLoading}

            className={mode === option.id ? 'active' : ''}

            onKeyDown={event => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const tabs = [...event.currentTarget.parentElement.querySelectorAll('button:not(:disabled)')];
              const index = tabs.indexOf(event.currentTarget);
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
                : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
              tabs[next]?.focus(); tabs[next]?.click();
            }}
            onClick={() => onModeChange(option.id)}

          >

            {lens && (option.id === 'since_last_checked' ? <Clock3 size={15} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />)}{option.label}

          </button>

        ))}

      </div>



      {lens && !card && <div className="catchup-reference">
        <div className="catchup-reference-label"><Clock3 size={14} aria-hidden="true" />{mode === 'since_last_checked' && latestCheckpoint ? 'Your saved place' : 'Your recap starts here'}</div>
        <strong>{mode === 'since_last_checked' && latestCheckpoint ? latestCheckpoint.position : 'Start of the match'}</strong>
        <span>{mode === 'since_last_checked' && latestCheckpoint ? `Innings ${latestCheckpoint.innings} · Only the play after this point` : 'The match story up to your current replay position'}</span>
      </div>}
      {mode === 'since_last_checked' && !latestCheckpoint && <p className="catchup-help" role="status">Save a checkpoint below when you stop watching. After the replay advances, Catch me up will cover only the play you missed.</p>}
      {!lens && !card && !isLoading && !error && <div className="catchup-idle"><div className="mini-empty">{latestCheckpoint && mode === 'since_last_checked'
        ? `You watched through innings ${latestCheckpoint.innings}, ${latestCheckpoint.position}. Catch up only on what happened after that.`
        : 'Get the full match story so far. Save a checkpoint when you finish watching to personalize your next recap.'}</div></div>}
      <button className="checkpoint-btn recap" onClick={onRefresh} disabled={isLoading || (mode === 'since_last_checked' && !latestCheckpoint)}>
        {isLoading ? <RefreshCw size={16} className={isSavingCheckpoint ? '' : 'spin'} aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
        <span>{isLoading ? (isSavingCheckpoint ? 'Saving checkpoint…' : 'Building catch-up…') : card ? 'Update catch-up' : lens ? (mode === 'since_last_checked' ? 'Catch me up' : 'Build full recap') : mode === 'since_last_checked' ? 'Catch up on what I missed' : 'Summarize full match so far'}</span>
        {lens && !isLoading && <ArrowRight size={16} aria-hidden="true" />}
      </button>
      {lens && !card && !isLoading && !error && <p className="catchup-help">Key moments, a short summary and the context behind them.</p>}
      {error && <div className={lens ? 'catchup-error' : 'mini-empty'} role="alert">{error}</div>}
      {!card && isLoading && !isSavingCheckpoint && <div className={lens ? 'catchup-loading' : 'mini-empty'} role="status">Reading your selected interval…</div>}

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

            <button className="story-toggle" aria-expanded={summaryExpanded} onClick={() => setSummaryExpanded((value) => !value)}>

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

              {lens ? 'This recap uses recorded match facts because the AI draft could not be verified.' : `Guardrail: ${card.validation.issues[0]}`}

            </div>

          )}



          <div className="catchup-meta">

            <span className={`src-badge ${card.validation?.source || ''}`}>

              {card.validation?.source === 'gemini' ? 'AI-assisted recap' : 'Recorded match facts'}

            </span>

            <span>

              {isLoading ? 'Updating…' : lens ? 'Saved briefing' : `${card.latency_ms} ms`}

            </span>

          </div>



          {turningPoints.length > 0 && (

            <div className="tp-block">

              <div className="tp-title">

                <Flame size={10} style={{ verticalAlign: 'middle' }} /> Turning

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

                  ) : null}

                  <button

                    aria-pressed={spotlight === point.event.event_id}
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
        {lens && <div className="catchup-save-intro"><BookmarkPlus size={17} aria-hidden="true" /><div><strong>Keep your place</strong><p>Save where you’ve watched up to.</p></div></div>}

        <button

          className="checkpoint-btn"

          onClick={onSaveCheckpoint}

          disabled={isSavingCheckpoint || saveDisabled || !state}
          title="Save this replay position as my viewing checkpoint"

        >

          {lens && <BookmarkPlus size={15} aria-hidden="true" />}{isSavingCheckpoint ? 'Saving…' : lens ? 'Save checkpoint' : 'I watched through here — save checkpoint'}

        </button>

        {latestCheckpoint && (

          <span className="checkpoint-note">

            {lens && <Check size={13} aria-hidden="true" />}Saved innings {latestCheckpoint.innings} · {latestCheckpoint.position}

          </span>

        )}

      </div>

    </div>

  );

}
