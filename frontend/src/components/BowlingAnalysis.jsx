import React, { useState } from 'react';

import { phaseBowling } from '../lib/bowlingAnalysis';

export default function BowlingAnalysis({ data }) {
  const [phase, setPhase] = useState('all');
  const s = data.snapshot;
  const events = data.events.filter(e => e.innings === s.innings);
  const rows = phaseBowling(events, s.innings, phase);
  const name = raw => Object.values(data.players).find(p => p.name === raw)?.display_name || raw;
  const overNumbers = [...new Set(events.map(e => e.over))].slice(-2);
  const overs = overNumbers.map(over => ({ over, deliveries: events.filter(e => e.over === over) }));
  const used = s.bowling_resources.filter(p => p.used_in_innings);
  const finished = used.filter(p => p.quota_balls_remaining === 0);
  return <>
    <h4>Bowling effectiveness by phase</h4>
    <label className="cache-label">Bowling phase<select value={phase} onChange={e => setPhase(e.target.value)}><option value="all">Innings so far</option><option value="powerplay">Powerplay · overs 1–6</option><option value="middle">Middle · overs 7–15</option><option value="death">Death · overs 16–20</option></select></label>
    {rows.length ? <table className="player-phases"><caption>Visible deliveries only · {s.bowling_team}</caption><thead><tr><th>Bowler</th><th>Overs</th><th>W / runs</th><th>Econ</th><th>Dots</th></tr></thead><tbody>{rows.map(r => <tr key={r.name}><th>{name(r.name)}</th><td>{Math.floor(r.balls / 6)}.{r.balls % 6}</td><td>{r.known ? `${r.wickets} / ${r.runs}` : '—'}</td><td>{r.known && r.balls ? (r.runs * 6 / r.balls).toFixed(2) : '—'}</td><td>{r.dots}/{r.balls}</td></tr>)}</tbody></table> : <p className="player-empty">No deliveries in this phase yet.</p>}
    <p className="cache-note">Bowler runs exclude byes and leg-byes. Wickets exclude run-outs and other dismissals not credited to the bowler. Compare economy alongside balls bowled; incomplete phases and small spells can mislead.</p>
    <h4>Tactical reading</h4><p className="cache-note">Analyst interpretation from recorded deliveries · no captain quote or intent inferred.</p>
    {overs.length ? <ul className="tactic-reading">{overs.map(({ over, deliveries }) => { const balls = deliveries.filter(e => e.legal).length; const bowlers = [...new Set(deliveries.map(e => name(e.bowler)))]; return <li key={over}>Over {over + 1}: {bowlers.join(' / ')} delivered {balls} legal balls, conceding {deliveries.reduce((sum, e) => sum + e.runs, 0)} team runs with {deliveries.filter(e => e.wicket).length} wickets. {balls < 6 ? 'This over is incomplete.' : ''}</li>; })}
    {overs.length === 2 && <li>{overs[0].deliveries.at(-1).bowler !== overs[1].deliveries[0].bowler ? `The bowling changed from ${name(overs[0].deliveries.at(-1).bowler)} to ${name(overs[1].deliveries[0].bowler)} between these overs.` : 'The same bowler appears in these two recorded overs.'} The record establishes the sequence, not the reason for it.</li>}
    <li>{finished.length ? `${finished.map(p => name(p.name)).join(', ')} ${finished.length === 1 ? 'has' : 'have'} completed the four-over quota.` : 'No used bowler has completed the four-over quota yet.'} {used.filter(p => p.quota_balls_remaining > 0).length} used bowling options retain quota; quota alone does not confirm fitness or captain selection.</li>
    {s.partnership.legal_balls > 0 && <li>The current stand has added {s.partnership.runs} from {s.partnership.legal_balls} legal balls ({(s.partnership.runs * 6 / s.partnership.legal_balls).toFixed(2)} per over). This describes the partnership rather than predicting its outcome.</li>}</ul> : <p className="player-empty">A tactical reading appears once bowling begins.</p>}
  </>;
}
