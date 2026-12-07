import React, { useState } from 'react';
import { shortTeam } from '../lib/matchView';
const signed = value => value === 0 ? 'Same' : `${value > 0 ? '+' : '−'}${Math.abs(value)}`;

export default function HistoricalComparisons({ data }) {
  const [selected, setSelected] = useState('');
  const s = data.snapshot, twins = s.match_twins;
  const examples = twins?.examples || [];
  const chosen = examples.find(t => t.match_id === selected) || examples[0];
  const meetings = data.team_meetings;
  const cutoff = data.provenance.historical_cutoff_exclusive;
  return <>
    <p className="cache-note">IPL history before {cutoff}. Every comparison uses the current replay position.</p>
    {!twins ? <p className="player-empty">Match Twins require an active chase with runs and balls remaining. Team history is available below.</p> : <>
      <dl className="cache-stats"><div><dt>Distinct comparable chases</dt><dd>{twins.sample_matches}</dd></div><div><dt>Historical chase success</dt><dd>{twins.historical_chase_success_pct == null ? 'Withheld' : `${twins.historical_chase_success_pct}%`}</dd></div></dl>
      <p className="cache-note">Historical outcomes, not live win probability. A percentage is withheld below {twins.filters.minimum_matches_for_rate} matches. Examples below are the nearest matches, not the whole sample.</p>
      <details className="cache-secondary"><summary>How these matches qualify</summary><p className="cache-note">Full-length, unrevised, untied IPL chases with a known winner. Search window: ±{twins.filters.balls_tolerance} balls, ±{twins.filters.wickets_tolerance} wickets and ±{twins.filters.runs_tolerance} runs needed. One closest over-end checkpoint per match; ranking weighs balls, wickets and required-rate distance. Teams, venue, era, pitch and player quality are not matched.</p></details>
      {chosen ? <>
        <label className="cache-label">Compare a historical match<select value={chosen.match_id} onChange={e => setSelected(e.target.value)}>{examples.map(t => <option key={t.match_id} value={t.match_id}>{t.date} · {shortTeam(t.batting_team)} vs {shortTeam(t.bowling_team)}</option>)}</select></label>
        <p><strong>{shortTeam(chosen.batting_team)} vs {shortTeam(chosen.bowling_team)}</strong><br /><small>{chosen.date} · {chosen.venue}</small></p>
        <table className="player-phases"><caption>Historical checkpoint versus now</caption><thead><tr><th>Situation</th><th>Now</th><th>Historical</th><th>Difference</th></tr></thead><tbody>{[['Runs needed', s.runs_needed, chosen.runs_needed], ['Balls left', s.balls_remaining, chosen.balls_remaining], ['Wickets lost', s.wickets, chosen.wickets], ['Required rate', s.rrr, chosen.rrr]].map(([label, now, then]) => <tr key={label}><th>{label}</th><td>{Number(now).toFixed(label === 'Required rate' ? 2 : 0)}</td><td>{Number(then).toFixed(label === 'Required rate' ? 2 : 0)}</td><td>{signed(Math.round((then - now) * 100) / 100)}</td></tr>)}</tbody></table>
        <p className="tactic-change">Why this twin: {chosen.runs_needed === s.runs_needed && chosen.balls_remaining === s.balls_remaining && chosen.wickets === s.wickets ? 'the runs needed, balls remaining and wickets lost match exactly.' : `it falls inside all three comparison windows, with ${Math.abs(chosen.runs_needed - s.runs_needed)} runs, ${Math.abs(chosen.balls_remaining - s.balls_remaining)} balls and ${Math.abs(chosen.wickets - s.wickets)} wickets difference.`}</p>
        <p>Historical outcome: <strong>{chosen.chase_won ? 'Chase completed' : 'Target defended'}</strong> · target {chosen.target}.</p><p className="cache-note">Similar score situations can produce different outcomes. This result does not imply the same result for the current match.</p>
      </> : <p className="player-empty">No historical chases meet this window.</p>}
      <h4>Current batters in comparable situations</h4><p className="cache-note">Previous IPL deliveries across opponents and franchises, selected by the same balls, wickets and runs-needed tolerances using the situation before each delivery. These are delivery samples, not full innings or pressure ratings.</p>
      {(s.similar_situation_batters || []).map(row => <div className="cache-twin" key={row.player_id}><strong>{data.players[row.player_id]?.display_name || row.name}</strong>{row.delivery_records ? <><dl className="cache-stats"><div><dt>Distinct matches</dt><dd>{row.matches}</dd></div><div><dt>Runs / balls faced</dt><dd>{row.runs} / {row.balls_faced}</dd></div><div><dt>Strike rate</dt><dd>{row.strike_rate ?? '—'}</dd></div><div><dt>Striker dismissals</dt><dd>{row.striker_dismissals}</dd></div></dl><p className="cache-note">{row.delivery_records} delivery records. Multiple qualifying deliveries can come from one match. Dismissals include striker run-outs; no batting average or success probability is inferred.</p></> : <p className="cache-note">No covered deliveries for this player in the comparison window.</p>}</div>)}
      {!s.similar_situation_batters?.length && <p className="cache-note">No surviving batter has a comparable-situation record available at this position.</p>}
    </>}
    <h4>Previous RCB–MI meetings</h4><p className="cache-note">{meetings.length} covered meetings before this fixture. Recent results below; different seasons and venues are not direct tactical comparisons.</p>
    {meetings.length ? <ol className="player-recent">{meetings.slice(0, 5).map(m => <li key={m.match_id}><div><strong>{m.result === 'tie' ? 'Tied regulation match' : m.winner ? `${shortTeam(m.winner)} won` : 'No winner recorded'}</strong><span>{m.date}</span></div><small>{m.venue}</small></li>)}</ol> : <p className="player-empty">No previous meetings in the covered archive.</p>}
  </>;
}
