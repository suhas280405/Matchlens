import React, { cloneElement, useEffect, useRef, useState } from 'react';
import { cachedMatchTwin } from '../lib/cachedMatchTwin';
import { fetchAnalystCache } from '../services/api';
import { shortTeam } from '../lib/matchView';
import './cached-analyst.css';
import PlayerIntelligence from './PlayerIntelligence';
import TacticalAnalysis from './TacticalAnalysis';
import VisualAnalytics from './VisualAnalytics';
import HistoricalComparisons from './HistoricalComparisons';
import TacticalOutlook from './TacticalOutlook';
import AIComparison from './AIComparison';
import { Activity, ArrowUpRight, BookOpen, Crosshair, Users, ChartNoAxesCombined, CloudSun, FlaskConical } from 'lucide-react';

const views = [
  ['overview', 'Overview', Activity], ['tactics', 'Tactics', Crosshair],
  ['outlook', 'Outlook', ArrowUpRight], ['players', 'Players', Users],
  ['history', 'History', BookOpen], ['charts', 'Charts', ChartNoAxesCombined],
  ['conditions', 'Conditions', CloudSun],
  ['compare', 'AI Compare', FlaskConical],
];

function Section({ title, summary, children, open = false }) {
  return <details className="cache-section" open={open || undefined}>
    <summary><strong>{title}</strong><span>{summary}</span></summary>
    <div className="cache-section-content">{children}</div>
  </details>;
}

export default function CachedAnalyst({ state, children, active = true }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [view, setView] = useState('overview');
  const panelHeading = useRef(null);
  const chooseView = next => {
    setView(next);
    requestAnimationFrame(() => panelHeading.current?.focus({ preventScroll: true }));
  };
  const matchId = state?.match_id;
  const innings = state?.current_innings;
  const runs = state?.runs;
  const wickets = state?.wickets;
  const balls = state?.legal_balls_bowled;
  const epoch = `${matchId}:${state?.replay?.stream_id}:${state?.replay?.generation}`;
  const position = state?.replay?.position;
  const positionRef = useRef(position);
  useEffect(() => { positionRef.current = position; }, [position]);
  useEffect(() => {
    if (String(matchId) !== '1529297' || !active) return;
    const controller = new AbortController();
    let live = true, timer, requestedPosition = -1;
    async function update() {
      if (positionRef.current != null && positionRef.current === requestedPosition) { timer = setTimeout(update, 1500); return; }
      requestedPosition = positionRef.current;
      try {
        const data = await fetchAnalystCache(controller.signal);
        if (live) { setResult({ ...data, epoch }); setError(''); }
      } catch (err) {
        if (live && !controller.signal.aborted) { requestedPosition = -1; setError(err.status === 404 ? 'unavailable' : 'Could not update analysis.'); }
      } finally { if (live) timer = setTimeout(update, 1500); }
    }
    update();
    return () => { live = false; clearTimeout(timer); controller.abort(); };
  }, [matchId, epoch, active, revision]);

  if (String(matchId) !== '1529297' || error === 'unavailable') return children;
  const s = result?.snapshot;
  const safe = result?.match_id === String(matchId) && result?.epoch === epoch && result.events.length <= (position ?? 0);
  const aligned = result?.match_id === String(matchId) && s?.innings === innings && s.runs === runs && s.wickets === wickets && s.legal_balls === balls;
  if (!result) return <div className="cache-loading" role="status">
    {error || 'Updating analysis for this delivery…'}
    <button onClick={() => setRevision(v => v + 1)}>Refresh analysis</button>
    <details><summary>Existing analyst tools</summary>{children}</details>
  </div>;

  const twins = s.match_twins;
  const sourceLinks = item => item.source_ids?.map(id => <a key={id} href={result.sources[id]?.url} target="_blank" rel="noreferrer">{result.sources[id]?.title}</a>);

  return <div className="cache-frame">{(!aligned || error) && <div className="cache-loading cache-pending" role="status">{error || (safe ? `Analysis as of innings ${s.innings}, ${s.overs} overs. Updating…` : 'Updating analysis for this delivery…')}<button onClick={() => setRevision(v => v + 1)}>Refresh analysis</button></div>}<div className="cached-analyst" style={{ visibility: safe ? 'visible' : 'hidden' }} inert={!safe} aria-hidden={!safe}>
    <header className="analyst-dashboard-head"><span className="analyst-eyebrow">IPL 2026 · MATCH 54 · RAIPUR</span><div><strong>{shortTeam(s.batting_team)} {s.runs}/{s.wickets}</strong><span>{s.overs} ov · Innings {s.innings}</span></div><p>{s.innings === 2 ? s.runs_needed <= 0 ? 'Target reached' : s.balls_remaining <= 0 || s.wickets >= 10 ? 'Innings complete' : `${s.runs_needed} needed from ${s.balls_remaining} balls` : `${s.balls_remaining} balls remaining in this innings`}</p><small>Analysis through this replay position · historical records before {result.provenance.historical_cutoff_exclusive}</small></header>
    <div className="analyst-nav" role="group" aria-label="Analyst dashboard sections">{views.map(([id, label, Icon]) => <button key={id} aria-pressed={view === id} aria-controls={`analyst-${id}`} onClick={() => chooseView(id)}><Icon size={15} aria-hidden="true" />{label}</button>)}</div>
    <h3 className="analyst-panel-title" ref={panelHeading} tabIndex={-1}>{views.find(([id]) => id === view)[1]}</h3>
    <div id="analyst-overview" hidden={view !== 'overview'}>
      <div className="analyst-kpis"><div><span>Current run rate</span><strong>{s.legal_balls ? (s.runs * 6 / s.legal_balls).toFixed(2) : '—'}</strong></div><div><span>{s.innings === 2 ? 'Required run rate' : 'Wickets in hand'}</span><strong>{s.innings === 2 ? s.balls_remaining > 0 && s.wickets < 10 && s.runs_needed > 0 ? s.rrr.toFixed(2) : '—' : 10 - s.wickets}</strong></div></div>
      <div className="analyst-callout"><span className="analyst-eyebrow">Resource watch</span><p>{s.bowling_resources.filter(p => p.used_in_innings && p.quota_balls_remaining > 0).length} used bowlers retain quota. {s.bowling_resources.filter(p => p.used_in_innings && p.quota_balls_remaining === 0).length} have completed their allocation.</p><small>Quota is a recorded resource, not confirmation of availability.</small></div>
      <div className="analyst-overview-cards">{[
        ['tactics', 'Read the tactics', 'Phase-wise bowling, dot pressure, scoring acceleration and the evidence behind bowling changes.'],
        ['outlook', 'Explore the next passage', 'Potential matchups, quota-compatible rotations and adjustable runs-and-wickets scenarios.'],
        ['history', 'Compare with history', twins ? `${twins.sample_matches} comparable chases. Inspect why each example qualifies and how its situation differs.` : 'Previous RCB–MI meetings. Match Twins appear during an active chase.'],
        ['players', 'Inspect the players', 'Opponent records, recent form and historical batter–bowler encounters.'],
        ['charts', 'See the match develop', 'Runs, rates, wickets, partnerships and phase comparisons.'],
      ].map(([id, title, detail]) => <button key={id} onClick={() => chooseView(id)}><span><strong>{title}</strong><small>{detail}</small></span><ArrowUpRight size={17} aria-hidden="true" /></button>)}</div>
      <p className="cache-note">Source: local Cricsheet delivery archive · {result.provenance.historical_files.toLocaleString()} historical matches. Match statistics use replayed deliveries only. Historical success rates are not live win probabilities.</p>
    </div>
    <div id="analyst-tactics" hidden={view !== 'tactics'}>
    <Section title="Live tactical analysis" summary="Dot pressure · acceleration · boundary contribution" open>
      <TacticalAnalysis key={matchId} data={result} />
    </Section>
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
    </div>
    <div id="analyst-outlook" hidden={view !== 'outlook'}><TacticalOutlook key={matchId} data={result} /></div>
    <div id="analyst-compare" hidden={view !== 'compare'}><AIComparison key={epoch} data={result} state={state} active={active && view === 'compare'} /></div>
    <div id="analyst-players" hidden={view !== 'players'}>
    <Section title="Player intelligence & matchups" summary="Opponent records · recent form · duels" open>
      <PlayerIntelligence key={matchId} data={result} />
    </Section>
    </div>
    <div id="analyst-history" hidden={view !== 'history'}>
    <Section title="Historical intelligence" summary={twins ? `${twins.sample_matches} comparable chases` : 'Match twins · team history'} open>
      <HistoricalComparisons key={matchId} data={result} />
    </Section>
    </div>
    <div id="analyst-charts" hidden={view !== 'charts'}>
    <Section title="Visual analytics" summary="Progression · rates · partnerships · phases" open>
      <VisualAnalytics key={matchId} data={result} />
    </Section>
    </div>
    <div id="analyst-conditions" hidden={view !== 'conditions'}>
    <Section title="Match conditions" summary="Pitch · weather · toss" open>
      {Object.entries(result.conditions).map(([key, item]) => <div className="cache-condition" key={key}><strong>{item.label}</strong><small>{item.status === 'tactical_interpretation' ? 'Analyst interpretation' : 'Published pre-match expectation'}</small><p>{item.summary}</p>{sourceLinks(item)}</div>)}
      <p className="cache-note">Raipur IPL archive: {result.venue_history.sample_matches} previous matches · average first innings {result.venue_history.average_first_innings_runs}. Small sample across older seasons.</p>
    </Section>
    {result.post_match_context.length > 0 && <Section title="Post-match explanations" summary="Reported statements">{result.post_match_context.map((item, i) => <div className="cache-condition" key={i}><p>{item.summary}</p>{sourceLinks(item)}</div>)}</Section>}
    </div>
    <details className="cache-secondary"><summary>Existing analyst tools & leverage pivots</summary>{cloneElement(children, { matchTwin: cachedMatchTwin(result) })}</details>
    <button className="cache-refresh" onClick={() => setRevision(v => v + 1)}>Refresh analysis</button>
  </div></div>;
}
