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
