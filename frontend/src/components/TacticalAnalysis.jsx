import React, { useState } from 'react';
import { tacticalWindow, summarizeTactics } from '../lib/tacticalAnalysis';
import BowlingAnalysis from './BowlingAnalysis';
import { shortTeam } from '../lib/matchView';

const rate = value => value == null ? '—' : value.toFixed(2);
const pct = value => value == null ? '—' : `${value.toFixed(1)}%`;

export default function TacticalAnalysis({ data }) {
  const [scope, setScope] = useState(12);
  const s = data.snapshot;
  const window = tacticalWindow(data.events, s.innings, scope);
  const current = summarizeTactics(window.recent);
  const previous = window.previous && summarizeTactics(window.previous);
  const delta = previous && current.rate != null && previous.rate != null ? current.rate - previous.rate : null;
  const activeChase = s.innings === 2 && s.runs_needed > 0 && s.balls_remaining > 0 && s.wickets < 10;
  return <>
    <label className="cache-label">Analysis window<select value={scope} onChange={e => setScope(e.target.value === 'innings' ? 'innings' : Number(e.target.value))}>
      <option value={6}>Last 6 legal balls</option><option value={12}>Last 12 legal balls</option><option value="innings">Innings so far</option>
    </select></label>
    <p className="cache-note">{shortTeam(s.batting_team)} · innings {s.innings} · through {s.overs} overs. {scope !== 'innings' && current.balls < scope ? `Only ${current.balls} legal ${current.balls === 1 ? "ball" : "balls"} available so far.` : ''}</p>
    {!window.recent.length ? <p className="player-empty">Tactical analysis appears after the first delivery of this innings.</p> : <>
      <div className="tactic-equation"><strong>{current.runs}/{current.wickets}</strong><span>{current.balls} legal {current.balls === 1 ? "ball" : "balls"} in this window</span></div>
      <h4>Dot-ball pressure</h4>
      <dl className="cache-stats"><div><dt>Dot balls</dt><dd>{current.dots} / {current.balls}</dd></div><div><dt>Dot-ball share</dt><dd>{pct(current.dotPct)}</dd></div></dl>
      <p className="cache-note">{current.dots} legal deliveries produced no team runs; {current.wickets} wicket{current.wickets === 1 ? '' : 's'} fell in this window. Wicket deliveries can also be dots.</p>
      <h4>Scoring acceleration</h4>
      <dl className="cache-stats"><div><dt>Window run rate</dt><dd>{rate(current.rate)}</dd></div><div><dt>{previous ? 'Previous window rate' : 'Comparison'}</dt><dd>{previous ? rate(previous.rate) : '—'}</dd></div></dl>
      {delta != null ? <p className="tactic-change">{Math.abs(delta) < 0.005 ? 'Scoring rate unchanged' : `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta).toFixed(2)} runs per over`} versus the preceding {scope} legal balls ({previous.runs} runs).</p> : <p className="cache-note">{scope === 'innings' ? 'Choose a recent-ball window to compare consecutive scoring rates.' : `A comparison appears after ${scope * 2} legal balls, when two complete windows are available.`}</p>}
      {activeChase && <p className="cache-note">Chase equation: {s.runs_needed} off {s.balls_remaining} · required rate {rate(s.rrr)}. The window rate describes recent scoring; it is not a forecast.</p>}
      <h4>Where the runs came from</h4>
      {current.boundaryRuns == null ? <p className="player-empty">Boundary classification is unavailable in this cache revision.</p> : <>
        <dl className="cache-stats"><div><dt>Boundary runs</dt><dd>{current.boundaryRuns} / {current.runs}</dd></div><div><dt>Share of team runs</dt><dd>{pct(current.boundaryPct)}</dd></div></dl>
        {current.runs > 0 && <div className="tactic-run-mix" aria-hidden="true"><span className="tactic-boundaries" style={{ flex: current.boundaryRuns }} /><span className="tactic-other" style={{ flex: current.otherBatRuns }} /><span className="tactic-extras" style={{ flex: current.extras }} /></div>}
        <ul className="tactic-legend"><li><i className="tactic-boundaries" />Boundaries: {current.fours} {current.fours === 1 ? "four" : "fours"} · {current.sixes} {current.sixes === 1 ? "six" : "sixes"}</li><li><i className="tactic-other" />Other batter runs: {current.otherBatRuns}</li><li><i className="tactic-extras" />Extras: {current.extras}</li></ul>
        {!current.runs && <p className="cache-note">No runs in this window; boundary share is not defined yet.</p>}
      </>}
      <details className="cache-secondary"><summary>Deliveries in this window ({window.recent.length})</summary><ol className="tactic-deliveries">{window.recent.map(e => <li key={e.delivery_index}><span>Over {e.over + 1} · delivery {e.delivery_in_over}</span><strong>{e.wicket ? 'W · ' : ''}{e.runs} run{e.runs === 1 ? '' : 's'}{!e.legal ? ` · ${e.extra_type === 'wides' ? 'wide' : 'no-ball'}` : ''}</strong></li>)}</ol></details>
    </>}
    <BowlingAnalysis data={data} />
    <details className="cache-secondary"><summary>How these figures are calculated</summary><p className="cache-note">A dot is a legal delivery with zero team runs. Recent windows count legal balls and include all extras after the preceding legal ball, including any trailing wides or no-balls. Run rate uses team runs per six legal balls. Boundary runs count recorded bat boundaries, excluding non-boundary fours or sixes; boundary share uses all team runs. Only replayed deliveries in the current innings are included.</p></details>
  </>;
}
