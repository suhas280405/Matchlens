import React, { useState } from 'react';
import { buildVisuals } from '../lib/visualAnalytics';
import { shortTeam } from '../lib/matchView';

const colors = ['#67e8f9', '#c4b5fd'];
const oversText = balls => `${Math.floor(balls / 6)}.${balls % 6}`;
function Plot({ series, label, unit = 'Runs' }) {
  const maxY = Math.max(1, ...series.flatMap(s => s.points.map(p => p.y)));
  const maxX = 120, px = x => 36 + x / maxX * 410, py = y => 160 - y / maxY * 135;
  return <><svg className="visual-plot" viewBox="0 0 460 195" role="img" aria-label={label}>
    {[0, .5, 1].map(f => <g key={f}><line x1="36" x2="446" y1={py(maxY * f)} y2={py(maxY * f)} stroke="#334155" /><text x="30" y={py(maxY * f) + 4} textAnchor="end">{(maxY * f).toFixed(unit === 'Runs' ? 0 : 1)}</text></g>)}
    {[0, 5, 10, 15, 20].map(o => <text key={o} x={px(o * 6)} y="179" textAnchor="middle">{o}</text>)}
    <text x="240" y="193" textAnchor="middle">Overs</text><text x="36" y="14">{unit}</text>
    {series.map((s, i) => <g key={s.label}><polyline fill="none" stroke={colors[i % 2]} strokeWidth="2.5" strokeDasharray={s.dashed ? '6 4' : undefined} points={s.points.map(p => `${px(p.x)},${py(p.y)}`).join(' ')} />{s.points.length === 1 && <circle cx={px(s.points[0].x)} cy={py(s.points[0].y)} r="3" fill={colors[i % 2]} />}{s.points.filter(p => p.wicket).map((p, n) => <circle key={n} cx={px(p.x)} cy={py(p.y)} r="4" fill={colors[i % 2]} stroke="#0f172a"><title>{s.label}: wicket at {oversText(p.x)}, score {p.y}</title></circle>)}</g>)}
  </svg><ul className="visual-legend">{series.map((s, i) => <li key={s.label}><i style={{ background: colors[i % 2] }} />{s.label}{s.dashed ? ' · dashed' : ''}</li>)}</ul></>;
}

export default function VisualAnalytics({ data }) {
  const [view, setView] = useState('worm');
  const [checkpoint, setCheckpoint] = useState(18);
  const innings = buildVisuals(data.events);
  const s = data.snapshot, current = innings[s.innings - 1];
  const firstTeam = s.innings === 1 ? s.batting_team : s.bowling_team;
  const names = [shortTeam(firstTeam), shortTeam(s.innings === 2 ? s.batting_team : s.bowling_team)];
  const visible = innings.filter(i => i.started);
  const maxCheckpoint = Math.floor(Math.max(...visible.map(i => i.balls), 0) / 6);
  const inspect = Math.min(checkpoint, maxCheckpoint);
  const rates = current.points.filter((p, i, a) => p.x > 0 && (p.x % 6 === 0 || i === a.length - 1)).map(p => ({ x: p.x, y: p.y * 6 / p.x }));
  const target = s.innings === 2 ? innings[0].runs + 1 : null;
  const required = target == null ? [] : current.points.filter((p, i, a) => p.x < 120 && p.y < target && (p.x % 6 === 0 || i === a.length - 1)).map(p => ({ x: p.x, y: (target - p.y) * 6 / (120 - p.x) }));
  return <>
    <label className="cache-label">Chart<select value={view} onChange={e => setView(e.target.value)}><option value="worm">Innings progression</option><option value="overs">Runs per over</option><option value="rates">Current vs required rate</option><option value="partnership">Partnership progression</option><option value="phases">Phase comparison</option></select></label>
    <p className="cache-note">Through innings {s.innings}, {s.overs} overs. Charts include only replayed deliveries.</p>
    {!visible.length ? <p className="player-empty">Charts appear after the first delivery.</p> : <>
      {view === 'worm' && <><Plot label="Cumulative innings scores; dots mark wickets" series={visible.map(i => ({ label: names[i.innings - 1], points: i.points }))} /><p className="cache-note">Dots mark wickets. Both innings use the same over scale; the chase line ends at the replay position.</p><label className="cache-label">Compare at completed over {inspect}<input aria-label="Comparison over" type="range" min="0" max={maxCheckpoint} value={inspect} onChange={e => setCheckpoint(Number(e.target.value))} /></label><table className="player-phases"><caption>Score after {inspect} completed overs</caption><thead><tr><th>Team</th><th>Score</th></tr></thead><tbody>{visible.map(i => { const p = [...i.points].reverse().find(p => p.over < inspect && p.x <= inspect * 6); return <tr key={i.innings}><th>{names[i.innings - 1]}</th><td>{i.balls < inspect * 6 ? 'Not reached yet' : `${p?.y ?? 0}/${p?.wickets ?? 0}`}</td></tr>; })}</tbody></table></>}
      {view === 'overs' && <><div className="visual-over-grid">{Array.from({ length: Math.max(...visible.map(i => i.overs.length)) }, (_, n) => <div key={n}><span>{n + 1}</span>{visible.map(i => { const o = i.overs[n]; return <div key={i.innings} className="visual-over-row"><small>{names[i.innings - 1]}</small><meter aria-label={`${names[i.innings - 1]} over ${n + 1} runs`} min="0" max={Math.max(1, ...visible.flatMap(j => j.overs.map(o => o.runs)))} value={o?.runs || 0} /><strong>{o ? `${o.runs}${o.wickets ? ` · ${o.wickets}w` : ''}${o.balls < 6 ? ' *' : ''}` : '—'}</strong></div>; })}</div>)}</div><p className="cache-note">* Incomplete over. Runs include extras; w marks wickets.</p></>}
      {view === 'rates' && <><p className="cache-note">Current rate: {current.balls ? (current.runs * 6 / current.balls).toFixed(2) : '—'}{s.innings === 2 ? ` · Required rate: ${s.runs_needed > 0 && s.balls_remaining > 0 ? s.rrr.toFixed(2) : 'Chase ended'}` : ''}</p><Plot label="Current innings run rate and chase required rate" unit="Runs / over" series={[{ label: `${names[s.innings - 1]} current rate`, points: rates }, ...(s.innings === 2 ? [{ label: 'Required rate', points: required, dashed: true }] : [])]} /><p className="cache-note">Rates sampled at over boundaries and the latest delivery. Required rate appears during a chase and ends when the target is reached or balls run out. These are scoring rates, not win probabilities.</p></>}
      {view === 'partnership' && <><Plot label="Runs added by successive wicket partnerships in this innings" series={current.stands.map((stand, n) => ({ label: `Stand ${n + 1}`, points: stand.points }))} /><table className="player-phases"><caption>{names[s.innings - 1]} wicket partnerships</caption><thead><tr><th>Stand</th><th>Runs</th><th>Legal balls</th><th>Status</th></tr></thead><tbody>{current.stands.map((stand, n) => <tr key={n}><th>{n + 1}</th><td>{stand.runs}</td><td>{stand.balls}</td><td>{stand.ended ? 'Wicket fell' : s.balls_remaining === 0 || s.runs_needed === 0 && s.innings === 2 ? 'Innings ended' : 'Unbroken so far'}</td></tr>)}</tbody></table><p className="cache-note">Each line shows team runs since the preceding wicket, including extras and runs on the wicket delivery. A new stand starts from zero; no future partnership is shown.</p></>}
      {view === 'phases' && <table className="player-phases"><caption>Phase totals · played balls only</caption><thead><tr><th>Phase / team</th><th>Runs / wkts</th><th>Balls</th><th>Rate</th></tr></thead><tbody>{[0, 1, 2].flatMap(p => visible.map(i => { const phase = i.phases[p]; return <tr key={`${p}:${i.innings}`}><th>{phase.label}<small className="visual-team">{names[i.innings - 1]}</small></th><td>{phase.balls || phase.runs ? `${phase.runs}/${phase.wickets}` : '—'}</td><td>{phase.balls}</td><td>{phase.balls ? (phase.runs * 6 / phase.balls).toFixed(2) : '—'}</td></tr>; }))}</tbody></table>}
      <details className="cache-secondary"><summary>Accessible innings data</summary><table className="player-phases"><caption>Latest visible innings totals</caption><thead><tr><th>Team</th><th>Score</th><th>Overs</th></tr></thead><tbody>{visible.map(i => <tr key={i.innings}><th>{names[i.innings - 1]}</th><td>{i.runs}/{i.wickets}</td><td>{oversText(i.balls)}</td></tr>)}</tbody></table></details>
    </>}
  </>;
}
