import React, { useEffect, useState } from 'react';
import { fetchAnalystCache } from '../services/api';
import { shortTeam } from '../lib/matchView';
import './cached-analyst.css';

function Section({ title, summary, children, open = false }) {
  return <details className="cache-section" open={open || undefined}>
    <summary><strong>{title}</strong><span>{summary}</span></summary>
    <div className="cache-section-content">{children}</div>
  </details>;
}

function Stats({ values }) {
  return <dl className="cache-stats">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>;
}

export default function CachedAnalyst({ state, children }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState('');
  const [scope, setScope] = useState('current_team');
  const [analysisRole, setAnalysisRole] = useState('batting');
  const [duelBatter, setDuelBatter] = useState('');
  const [duelBowler, setDuelBowler] = useState('');
  const matchId = state?.match_id;
  const innings = state?.current_innings;
  const runs = state?.runs;
  const wickets = state?.wickets;
  const balls = state?.legal_balls_bowled;
  useEffect(() => {
    if (String(matchId) !== '1529297') return;
    const controller = new AbortController();
    let active = true;
    fetchAnalystCache(controller.signal).then(data => {
      if (active) { setResult(data); setError(''); }
    }).catch(err => {
      if (active && !controller.signal.aborted) setError(err.status === 404 ? 'unavailable' : 'Could not update analysis.');
    });
    return () => { active = false; controller.abort(); };
  }, [matchId, innings, runs, wickets, balls, revision]);

  if (String(matchId) !== '1529297' || error === 'unavailable') return children;
  const s = result?.snapshot;
  const aligned = result?.match_id === String(matchId) && s?.innings === innings && s.runs === runs && s.wickets === wickets && s.legal_balls === balls;
  if (!aligned) return <div className="cache-loading" role="status">
    {error || 'Updating analysis for this delivery…'}
    <button onClick={() => setRevision(v => v + 1)}>Refresh analysis</button>
    <details><summary>Existing analyst tools</summary>{children}</details>
  </div>;

  const players = Object.entries(result.players);
  const byName = name => players.find(([, p]) => p.name === name);
  const chosen = players.find(([id]) => id === selected) || byName(s.current_batters[0]) || players[0];
  const [pid, player] = chosen;
  const history = result.player_history[pid];
  const isBowling = analysisRole === 'bowling';
  const record = (isBowling ? history.opponent_bowling : history.opponent_batting)[scope];
  const recent = (isBowling ? history.recent_bowling : history.recent_batting).slice(0, 5);
  const opponent = player.team === s.batting_team ? s.bowling_team : s.batting_team;
  const batter = players.find(([id]) => id === duelBatter) || byName(s.current_batters[0]) || players[0];
  const bowlingChoices = players.filter(([, p]) => p.team !== batter?.[1].team && p.bowling_style);
  const bowler = bowlingChoices.find(([id]) => id === duelBowler) || bowlingChoices.find(([, p]) => p.name === s.bowler) || bowlingChoices[0];
  const duel = batter && bowler ? result.matchups[`${batter[0]}:${bowler[0]}`] : null;
  const twins = s.match_twins;
  const inningsEvents = result.events.filter(e => e.innings === innings);
  const overs = [...new Set(inningsEvents.map(e => e.over))].map(over => ({ over: over + 1,
    runs: inningsEvents.filter(e => e.over === over).reduce((sum, e) => sum + e.runs, 0) }));
  const maxOver = Math.max(1, ...overs.map(o => o.runs));
  const sourceLinks = item => item.source_ids?.map(id => <a key={id} href={result.sources[id]?.url} target="_blank" rel="noreferrer">{result.sources[id]?.title}</a>);

  return <div className="cached-analyst">
    <div className="cache-match"><span>IPL 2026 · MATCH 54</span><strong>RCB vs MI · Raipur</strong><small>10 May · Analysis at {s.overs} overs</small></div>
    <Section title="Bowling resources" summary={`${s.balls_remaining} balls left`} open>
      <p className="cache-note">{shortTeam(s.bowling_team)} · Remaining quota; availability depends on the captain.</p>
      {s.bowling_resources.filter(p => p.used_in_innings).map(p => <div className="cache-resource" key={p.player_id}>
        <div><strong>{result.players[p.player_id]?.display_name || p.name}</strong><small>{p.wickets}/{p.runs_conceded} · {p.bowling_group}</small></div>
        <span>{p.quota_balls_remaining ? `${Math.floor(p.quota_balls_remaining / 6)}.${p.quota_balls_remaining % 6} left` : 'Completed'}</span>
        <meter min="0" max="24" value={p.quota_balls_remaining} aria-label={`${p.name}: ${p.quota_balls_remaining} quota balls remaining`} />
      </div>)}
      <details className="cache-secondary"><summary>Other active bowling options</summary>{s.bowling_resources.filter(p => !p.used_in_innings).map(p => <p key={p.player_id}>{result.players[p.player_id]?.display_name} · {p.bowling_group} · yet to bowl</p>)}</details>
      <p className="cache-note">Partnership since the last wicket: {s.partnership.runs} runs from {s.partnership.legal_balls} legal balls.</p>
    </Section>
    <Section title="Player intelligence" summary={player.display_name} open>
      <label className="cache-label">Explore a player<select value={pid} onChange={e => setSelected(e.target.value)}>{players.map(([id, p]) => <option key={id} value={id}>{p.display_name} · {shortTeam(p.team)}</option>)}</select></label>
      <p className="cache-note">{player.batting_hand}-hand bat{player.bowling_style ? ` · ${player.bowling_style}` : ''}</p>
      <label className="cache-label">Performance<select value={analysisRole} onChange={e => setAnalysisRole(e.target.value)}><option value="batting">Batting</option><option value="bowling">Bowling</option></select></label>
      <label className="cache-label">Record against {shortTeam(opponent)}<select value={scope} onChange={e => setScope(e.target.value)}><option value="current_team">While playing for {shortTeam(player.team)}</option><option value="all_teams">Across IPL teams</option><option value="powerplay">Powerplay · across teams</option><option value="middle">Middle overs · across teams</option><option value="death">Death overs · across teams</option></select></label>
      {record ? <><Stats values={isBowling ? [['Matches', record.matches], ['Wickets', record.bowler_wickets], ['Economy', record.economy]] : [['Matches', record.matches], ['Runs', record.runs], ['Balls', record.balls_faced], ['Strike rate', record.strike_rate]]} /></> : <p className="cache-note">No covered encounters for this scope.</p>}
      <p className="cache-note">Last {recent.length} {isBowling ? 'bowling appearances' : 'batting innings'} before this match</p>
      <div className="cache-form">{recent.map(r => <span key={r.match_id} title={`${r.date} vs ${r.opponent}`}>{isBowling ? `${r.bowler_wickets}/${r.runs_conceded}` : `${r.runs} (${r.balls_faced})`}<small>{shortTeam(r.opponent)}</small></span>)}</div>
      {!recent.length && <p className="cache-note">No previous qualifying innings in the archive.</p>}
      <p className="cache-note">Historical data excludes this match and later fixtures.</p>
    </Section>
    <Section title="Batter–bowler matchup" summary={duel ? `${duel.balls_faced} balls` : 'Explore the current pairing'}>
      <label className="cache-label">Batter<select value={batter?.[0] || ''} onChange={e => setDuelBatter(e.target.value)}>{players.map(([id, p]) => <option key={id} value={id}>{p.display_name}</option>)}</select></label>
      <label className="cache-label">Opposing bowler<select value={bowler?.[0] || ''} onChange={e => setDuelBowler(e.target.value)}>{bowlingChoices.map(([id, p]) => <option key={id} value={id}>{p.display_name}</option>)}</select></label>
      <p className="cache-note">Explore prior IPL meetings across teams. Default: surviving batter vs last bowler.</p>
      {duel ? <><Stats values={ [['Runs', duel.runs], ['Balls', duel.balls_faced], ['Dismissals', duel.bowler_wickets], ['Strike rate', duel.strike_rate]]} /><p className="cache-note">{duel.matches} matches. Sample describes previous encounters; it does not establish a tactical advantage.</p></> : <p className="cache-note">No covered matchup available for this pairing.</p>}
    </Section>
    <Section title="Historical match twins" summary={twins ? `${twins.sample_matches} comparable chases` : 'Available during the chase'}>
      {twins ? <><Stats values={ [['Chases', twins.sample_matches], ['Chase success', twins.historical_chase_success_pct == null ? 'Small sample' : `${twins.historical_chase_success_pct}%`]]} /><p className="cache-note">Historical comparison, not live win probability. Window: ±12 balls, ±2 wickets, ±{twins.filters.runs_tolerance} runs.</p>{twins.examples.map(t => <div className="cache-twin" key={t.match_id}><strong>{shortTeam(t.batting_team)} vs {shortTeam(t.bowling_team)} · {t.date.slice(0, 4)}</strong><p>{t.runs_needed} off {t.balls_remaining} · {t.wickets} down</p><small>{t.chase_won ? 'Chase completed' : 'Target defended'}</small></div>)}</> : <p className="cache-note">Comparable chase situations appear once a chase is in progress.</p>}
    </Section>
    <Section title="Scoring pattern" summary={`${shortTeam(s.batting_team)} · this innings`}>
      <div className="cache-bars" role="img" aria-label={overs.map(o => `Over ${o.over}: ${o.runs} runs`).join('; ')}>{overs.map(o => <div key={o.over} title={`Over ${o.over}: ${o.runs} runs`}><span>{o.runs}</span><i style={{ height: `${Math.max(2, o.runs / maxOver * 70)}px` }} /><small>{o.over}</small></div>)}</div>
      <p className="cache-note">Runs by over · the current over may be incomplete.</p>
    </Section>
    <Section title="Match conditions" summary="Pitch · weather · toss">
      {Object.entries(result.conditions).map(([key, item]) => <div className="cache-condition" key={key}><strong>{item.label}</strong><small>{item.status === 'tactical_interpretation' ? 'Analyst interpretation' : 'Published pre-match expectation'}</small><p>{item.summary}</p>{sourceLinks(item)}</div>)}
      <p className="cache-note">Raipur IPL archive: {result.venue_history.sample_matches} previous matches · average first innings {result.venue_history.average_first_innings_runs}. Small sample across older seasons.</p>
    </Section>
    <Section title="What if…" summary="Next-over scenarios">
      <p className="cache-note">Hypothetical next over, with no wickets lost. These are calculations, not predictions.</p>
      {result.what_if.length ? result.what_if.map(w => <div className="cache-scenario" key={w.assumed_next_over_runs}><strong>{w.assumed_next_over_runs}-run over</strong><span>{w.outcome === 'target_reached' ? 'Target reached' : `${w.runs_needed_after} needed from ${w.balls_remaining_after}`}</span></div>) : <p className="cache-note">Next-over scenarios need an active chase with at least six balls left.</p>}
    </Section>
    {result.post_match_context.length > 0 && <Section title="Post-match explanations" summary="Reported statements">{result.post_match_context.map((item, i) => <div className="cache-condition" key={i}><p>{item.summary}</p>{sourceLinks(item)}</div>)}</Section>}
    <details className="cache-secondary"><summary>Existing analyst tools & leverage pivots</summary>{children}</details>
    <button className="cache-refresh" onClick={() => setRevision(v => v + 1)}>Refresh analysis</button>
  </div>;
}
