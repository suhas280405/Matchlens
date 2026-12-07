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
