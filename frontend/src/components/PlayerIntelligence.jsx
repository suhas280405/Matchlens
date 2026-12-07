import React, { useState } from 'react';
import { shortTeam } from '../lib/matchView';

function Metrics({ values }) {
  return <dl className="cache-stats">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>;
}

function Matchup({ pid, player, bowling, players, matchups, snapshot }) {
  const [selected, setSelected] = useState('');
  const opponents = players.filter(([, p]) => p.team !== player.team && (bowling || p.bowling_style));
  const preferred = bowling ? snapshot.current_batters[0] : snapshot.bowler;
  const other = opponents.find(([id]) => id === selected) || opponents.find(([, p]) => p.name === preferred) || opponents[0];
  const duel = other && matchups[bowling ? `${other[0]}:${pid}` : `${pid}:${other[0]}`];
  return <div className="player-duel">
    <h4>{bowling ? 'Against an opposing batter' : 'Against an opposing bowler'}</h4>
    <label className="cache-label">{bowling ? 'Batter' : 'Bowler'}<select value={other?.[0] || ''} onChange={e => setSelected(e.target.value)}>{opponents.map(([id, p]) => <option key={id} value={id}>{p.display_name}</option>)}</select></label>
    <p><strong>{bowling ? other?.[1].display_name : player.display_name}</strong> vs {bowling ? player.display_name : other?.[1].display_name}</p>
    {duel ? <>
      <Metrics values={ [['Runs', duel.runs], ['Balls faced', duel.balls_faced], ['Bowler dismissals', duel.bowler_wickets], ['Strike rate', duel.strike_rate]]} />
      <p className="cache-note">{duel.matches} previous IPL matches · across franchises. {duel.balls_faced} balls is the full covered sample; these figures alone do not establish an advantage.</p>
    </> : <p className="player-empty">No previous encounter found in the covered IPL archive. This does not establish an advantage for either player.</p>}
  </div>;
}

export default function PlayerIntelligence({ data }) {
  const [selection, setSelection] = useState(null);
  const [scope, setScope] = useState('current_team');
  const [showTen, setShowTen] = useState(false);
  const players = Object.entries(data.players);
  const s = data.snapshot;
  const activeNames = [...s.current_batters, s.bowler].filter(Boolean);
  const fallback = players.find(([, p]) => p.name === s.current_batters[0]) || players.find(([, p]) => p.name === s.bowler) || players[0];
  const chosen = players.find(([id]) => id === selection?.id) || fallback;
  if (!chosen) return <p className="cache-note">Player context is not available yet.</p>;
  const [pid, player] = chosen;
  const role = selection?.role || (player.team === s.batting_team ? 'batting' : 'bowling');
  const bowling = role === 'bowling';
  const history = data.player_history[pid];
  const records = (bowling ? history.opponent_bowling : history.opponent_batting);
  const record = records[scope];
  const recent = bowling ? history.recent_bowling : history.recent_batting;
  const opponent = player.team === s.batting_team ? s.bowling_team : s.batting_team;
  const choose = id => {
    const p = data.players[id];
    setSelection({ id, role: p.name === s.bowler || !data.player_history[id].recent_batting.length ? 'bowling' : 'batting' });
  };
  return <>
    <div className="player-context-head"><span>{selection ? 'Exploring a player' : 'Following the replay'}</span>{selection && <button onClick={() => setSelection(null)}>Follow live players</button>}</div>
    <div className="player-quick" aria-label="Players at this replay position">{players.filter(([, p]) => activeNames.includes(p.name)).map(([id, p]) => <button key={id} aria-pressed={id === pid} onClick={() => choose(id)}>{p.display_name}<small>{p.name === s.bowler ? 'Last bowler' : 'At the crease'}</small></button>)}</div>
    <label className="cache-label">Explore a player<select value={pid} onChange={e => choose(e.target.value)}>{players.map(([id, p]) => <option key={id} value={id}>{p.display_name} · {shortTeam(p.team)}</option>)}</select></label>
    <div className="player-identity"><h3>{player.display_name}</h3><p>{shortTeam(player.team)} vs {shortTeam(opponent)}</p><small>{player.batting_hand === 'left' ? 'Left' : 'Right'}-hand bat{player.bowling_style ? ` · ${player.bowling_style}` : ''}</small></div>
    <div className="player-role" aria-label="Performance type">{['batting', 'bowling'].map(value => <button key={value} aria-pressed={role === value} onClick={() => setSelection({ id: pid, role: value })}>{value === 'batting' ? 'Batting' : 'Bowling'}</button>)}</div>
    <label className="cache-label">Record against {shortTeam(opponent)}<select value={scope} onChange={e => setScope(e.target.value)}><option value="current_team">While playing for {shortTeam(player.team)}</option><option value="all_teams">Across IPL franchises</option></select></label>
    {record ? <><Metrics values={bowling ? [['Matches', record.matches], ['Wickets', record.bowler_wickets], ['Legal balls', record.legal_balls], ['Economy', record.economy]] : [['Matches', record.matches], ['Runs', record.runs], ['Balls faced', record.balls_faced], ['Strike rate', record.strike_rate]]} /><p className="cache-note">{scope === 'current_team' ? `For ${shortTeam(player.team)}` : 'Across franchises'} against {shortTeam(opponent)} · only matches before 10 May 2026.</p></> : <p className="player-empty">No covered {role} encounters for this opponent and franchise scope. Try “Across IPL franchises”.</p>}
    <details className="cache-secondary"><summary>Phase breakdown vs {shortTeam(opponent)} · across franchises</summary><p className="cache-note">These phase samples include all IPL franchises the player represented.</p><table className="player-phases"><caption>{role === 'batting' ? 'Batting' : 'Bowling'} against {shortTeam(opponent)}</caption><thead><tr><th>Phase</th><th>Matches</th><th>{bowling ? 'Wickets' : 'Runs / balls'}</th><th>{bowling ? 'Econ' : 'SR'}</th></tr></thead><tbody>{[['powerplay', '1–6'], ['middle', '7–15'], ['death', '16–20']].map(([key, label]) => <tr key={key}><th>Overs {label}</th><td>{records[key]?.matches ?? '—'}</td><td>{records[key] ? bowling ? records[key].bowler_wickets : `${records[key].runs} / ${records[key].balls_faced}` : '—'}</td><td>{records[key]?.[bowling ? 'economy' : 'strike_rate'] ?? '—'}</td></tr>)}</tbody></table></details>
    <h4>Recent {bowling ? 'bowling appearances' : 'batting innings'}</h4><p className="cache-note">All opponents · before this match · newest first</p>
    {recent.length ? <><ol className="player-recent">{recent.slice(0, showTen ? 10 : 5).map(r => <li key={r.match_id}><div><strong>{bowling ? `${r.bowler_wickets}/${r.runs_conceded}` : `${r.runs} (${r.balls_faced})`}</strong><span>vs {shortTeam(r.opponent)}</span></div><small>{r.date}{bowling ? ` · ${Math.floor(r.legal_balls / 6)}.${r.legal_balls % 6} overs` : ''}</small></li>)}</ol>{recent.length > 5 && <button className="player-more" onClick={() => setShowTen(v => !v)}>{showTen ? 'Show last 5' : `Show last ${Math.min(10, recent.length)}`}</button>}</> : <p className="player-empty">No qualifying {role} appearances found before this match.</p>}
    <Matchup key={`${pid}:${role}`} pid={pid} player={player} bowling={bowling} players={players} matchups={data.matchups} snapshot={s} />
    <details className="cache-secondary"><summary>Data scope & definitions</summary><p className="cache-note">Computed from the local Cricsheet IPL archive. The featured match and later fixtures are excluded. Missing history means no covered records, rather than zero ability.</p><p className="cache-note">{data.metric_definitions.balls_faced}. {data.metric_definitions.bowler_wickets}. {data.metric_definitions.runs_conceded}.</p></details>
  </>;
}
