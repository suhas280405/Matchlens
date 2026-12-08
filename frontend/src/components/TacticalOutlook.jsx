import React, { useState } from 'react';
import { bowlingOptions, whatIf } from '../lib/tacticalOutlook';

export default function TacticalOutlook({ data }) {
  const [runs, setRuns] = useState(8);
  const [wickets, setWickets] = useState(0);
  const [selectedBowler, setSelectedBowler] = useState('');
  const s = data.snapshot;
  const options = bowlingOptions(s, data.events);
  const name = p => data.players[p.player_id]?.display_name || p.name;
  if (!options.active) return <div className="player-empty">This innings is complete. Review the tactical analysis and historical comparisons; no upcoming overs remain.</div>;
  const bowlers = s.bowling_resources.filter(p => p.quota_balls_remaining > 0 && data.players[p.player_id]?.bowling_style);
  const chosen = bowlers.find(p => p.player_id === selectedBowler) || bowlers.find(p => p.used_in_innings && p.name !== options.lastBowler) || bowlers[0];
  const assumedWickets = Math.min(wickets, 10 - s.wickets);
  const scenario = whatIf(s, runs, assumedWickets);
  const nextOver = Math.floor(s.legal_balls / 6) + 1;
  return <>
    <div className="analyst-callout"><span className="analyst-eyebrow">The next passage</span><h3>{s.innings === 2 ? `${s.runs_needed} needed from ${s.balls_remaining}` : `${s.balls_remaining} balls to build the total`}</h3><p>{s.innings === 2 ? `${10 - s.wickets} wickets in hand · ${s.rrr.toFixed(2)} runs per over required.` : `${s.runs}/${s.wickets} after ${s.overs} overs.`}</p><small>Recorded equation · options below are hypothetical, not a forecast.</small></div>
    <h3>Overs to watch</h3>
    <ul className="tactic-reading"><li>Over {nextOver}{options.partialOver ? ` is in progress; ${6 - s.legal_balls % 6} legal balls remain in it.` : ' is the next over.'} {s.innings === 2 ? `Every dot leaves the same ${s.runs_needed} runs to find from fewer balls.` : 'Compare the scoring window with bowling effectiveness before choosing an option.'}</li><li>{s.legal_balls < 36 ? 'The powerplay ends after 6 overs.' : s.legal_balls < 90 ? 'The death-over phase begins with over 16.' : `The final phase has ${s.balls_remaining} legal balls remaining.`} These are phase boundaries, not predicted turning points.</li></ul>
    <h3>Bowling options with quota</h3><p className="cache-note">Bowlers already used in this innings. Remaining quota does not confirm fitness or the captain’s choice.</p>
    {options.candidates.length ? options.candidates.map(p => <div className="cache-resource" key={p.player_id}><div><strong>{name(p)}</strong><small>{p.wickets}/{p.runs_conceded} from {Math.floor(p.balls_bowled / 6)}.{p.balls_bowled % 6} overs · {p.bowling_group}</small></div><span>{p.quota_balls_remaining} balls left</span></div>) : <p className="player-empty">{s.bowling_resources.some(p => p.used_in_innings) ? 'Previously used bowlers have no quota remaining.' : 'No bowler has been used yet.'} Explore the active lineup below.</p>}
    <details className="cache-secondary"><summary>Possible two-over rotations</summary><p className="cache-note">Illustrative quota-compatible pairs from used bowlers, in roster order. Adjacent overs use different bowlers; the bowler who just finished is excluded from the first over. This is not a ranked recommendation.</p>{options.rotations.length ? options.rotations.map(([a, b]) => <div className="cache-scenario" key={`${a.player_id}:${b.player_id}`}><strong>Overs {nextOver} → {nextOver + 1}</strong><span>{name(a)} → {name(b)}</span></div>) : <p className="player-empty">{options.partialOver ? 'Finish the current over to compare complete two-over rotations.' : 'Not enough overs or used-bowler quota for a two-over rotation.'}</p>}</details>
    <h3>Potential batter–bowler matchups</h3><p className="cache-note">Choose an active bowling option. Batters below are the surviving batters already observed; incoming batters and future bowling choices are not assumed.</p>
    {chosen ? <><label className="cache-label">Explore a bowling option<select value={chosen.player_id} onChange={e => setSelectedBowler(e.target.value)}>{bowlers.map(p => <option key={p.player_id} value={p.player_id}>{name(p)} · {p.quota_balls_remaining} quota balls{!p.used_in_innings ? ' · yet to bowl' : ''}</option>)}</select></label>{s.current_batters.map(raw => {
      const batter = Object.entries(data.players).find(([, p]) => p.name === raw);
      const record = batter && data.matchups[`${batter[0]}:${chosen.player_id}`];
      return <article className="analyst-matchup" key={raw}><strong>{batter?.[1].display_name || raw} vs {name(chosen)}</strong>{record ? <><dl className="cache-stats"><div><dt>Runs / balls faced</dt><dd>{record.runs} / {record.balls_faced}</dd></div><div><dt>Bowler dismissals</dt><dd>{record.bowler_wickets}</dd></div></dl><p className="cache-note">{record.matches} prior IPL matches · before {data.provenance.historical_cutoff_exclusive} · across franchises. A small sample does not establish an advantage.</p></> : <p className="cache-note">No previous encounter in the covered archive. No matchup advantage inferred.</p>}</article>;
    })}{!s.current_batters.length && <p className="player-empty">No surviving batter is known at this replay position yet.</p>}</> : <p className="player-empty">No sourced bowling options with quota are available.</p>}
    <h3>What if the next {scenario.ballsUsed} balls…</h3><p className="cache-note">Adjust runs and wickets for a hypothetical {scenario.ballsUsed}-legal-ball passage. This does not advance the replay. Runs are assumed scored before any innings-ending event.</p>
    <div className="analyst-scenario-controls"><label className="cache-label">Runs scored<select value={runs} onChange={e => setRuns(Number(e.target.value))}>{[0, 4, 6, 8, 10, 12, 16, 20, 24, 36].map(n => <option key={n} value={n}>{n} runs</option>)}</select></label><label className="cache-label">Wickets lost<select value={assumedWickets} onChange={e => setWickets(Number(e.target.value))}>{Array.from({ length: Math.min(3, 10 - s.wickets) + 1 }, (_, n) => <option key={n} value={n}>{n} wicket{n === 1 ? '' : 's'}</option>)}</select></label></div>
    <div className="analyst-callout" role="status"><span className="analyst-eyebrow">Hypothetical result</span><h3>{scenario.total}/{scenario.wicketsAfter}</h3><p>{scenario.outcome === 'target_reached' ? 'Target reached.' : scenario.outcome === 'scores_level' ? 'Scores level at the end of the innings; any tie-break is outside this scenario.' : scenario.outcome === 'short' ? `Innings ends ${scenario.needed - 1} runs behind the opposition.` : s.innings === 2 ? `${scenario.needed} needed from ${scenario.ballsLeft} balls · required rate ${scenario.rate.toFixed(2)}.` : `${scenario.ballsLeft} balls remaining${scenario.outcome === 'innings_end' ? ' · innings complete' : ''}.`}</p></div>
  </>;
}
