import React, { useEffect, useRef, useState } from 'react';
import { compareAIProviders, fetchAIComparisonStatus } from '../services/api';
import { tacticalWindow } from '../lib/tacticalAnalysis';

const labels = { accepted: 'Passed automated checks', rejected: 'Answer withheld by factual checks',
  invalid_response: 'Invalid response format', error: 'Provider unavailable', timeout: 'Timed out', unconfigured: 'Key not configured' };

export default function AIComparison({ data, state, active }) {
  const [availability, setAvailability] = useState(null);
  const [scope, setScope] = useState('recent');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const requestRef = useRef(null);
  const snapshot = data.snapshot;
  const aligned = data.events.length === state.replay?.position;
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    fetchAIComparisonStatus(controller.signal).then(setAvailability).catch(() => {});
    return () => { controller.abort(); requestRef.current?.abort(); };
  }, [active]);

  const compare = async () => {
    if (pending || !aligned) return;
    const controller = new AbortController();
    requestRef.current?.abort(); requestRef.current = controller;
    const recent = tacticalWindow(data.events, snapshot.innings, 12).recent;
    const from = scope === 'full' ? 0 : Math.max(0, (recent[0]?.delivery_index || 1) - 1);
    const window = { match_id: data.match_id, stream_id: state.replay.stream_id,
      generation: state.replay.generation, from_index: from, to_index: data.events.length };
    setPending(true); setError(''); setResult(null);
    const timeout = setTimeout(() => controller.abort(), 35000);
    try {
      const response = await compareAIProviders(window, controller.signal);
      if (!controller.signal.aborted && response.match_id === window.match_id
          && response.stream_id === window.stream_id && response.generation === window.generation
          && response.from_index === window.from_index && response.to_index === window.to_index) setResult(response);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.status === 409 ? 'Replay changed. Wait for the current analysis and try again.'
        : err.status === 429 ? 'A comparison is already running. Try again shortly.'
          : 'Comparison unavailable. Check that the updated backend is running. Normal Gemini features remain available.');
      else if (requestRef.current === controller) setError('Comparison stopped or timed out. Provider calls already sent may finish on the server; retrying the same window can reuse that result.');
    } finally {
      clearTimeout(timeout);
      if (requestRef.current === controller) { requestRef.current = null; setPending(false); }
    }
  };

  const visible = result && result.stream_id === state.replay?.stream_id
    && result.generation === state.replay?.generation && result.to_index <= state.replay?.position;
  return <>
    <div className="analyst-callout"><span className="analyst-eyebrow">Optional provider experiment</span><h3>Gemini vs Groq</h3><p>Compare two recaps of the same replay window. Normal catch-up and delivery explanations continue using Gemini.</p><small>Runs only when you click. Each new comparison sends one request to each configured provider and may use API quota.</small></div>
    <div className="ai-provider-status">{availability?.providers.map(p => <div key={p.provider}><strong>{p.provider === 'groq' ? 'Groq' : 'Gemini'}</strong><span>{p.configured ? 'Key configured' : 'Key missing'}</span><small>{p.model}</small></div>)}</div>
    <label className="cache-label">Comparison window<select value={scope} disabled={pending} onChange={e => { setScope(e.target.value); setResult(null); setError(''); }}><option value="recent">Last 12 legal balls of this innings</option><option value="full">Full match so far</option></select></label>
    <button className="ai-compare-run" disabled={pending || !aligned || !data.events.length} onClick={compare}>{pending ? 'Comparing Gemini and Groq…' : 'Compare both providers'}</button>
    {!aligned && <p className="cache-note">Waiting for analysis to catch up with the replay before comparing.</p>}
    {!data.events.length && <p className="cache-note">Advance at least one delivery to compare a recap.</p>}
    {pending && <p role="status" className="cache-note">Both providers receive the same facts and prompt. The replay keeps its current position.</p>}
    {error && <p role="alert" className="player-empty">{error}</p>}
    {visible && <div className="ai-comparison-results"><p className="cache-note">{result.cached ? 'Saved comparison · no new provider calls' : 'New comparison'} · {result.window.from_label} → {result.window.to_label}. {result.to_index < state.replay.position ? 'Replay has advanced; these answers remain pinned to that window.' : ''}</p><p className="cache-note">Same prompt, facts, output format and temperature. Models can use different tokenization and reasoning. Automated checks catch some factual errors; assess clarity, relevance and cricket reasoning yourself.</p>
      {result.results.map(r => <article className="ai-provider-result" key={r.provider}><header><h3>{r.provider === 'groq' ? 'Groq' : 'Gemini'}</h3><span>{(r.latency_ms / 1000).toFixed(2)} s</span></header><small>{r.model}</small><p className={`ai-validation ai-validation-${r.status}`}>{labels[r.status]}</p>{r.error && <p>{r.error}</p>}{r.narrative && <><h4>{r.narrative.headline}</h4><p>{r.narrative.summary}</p><ul>{r.narrative.progression.map((line, i) => <li key={i}>{line}</li>)}</ul>{r.narrative.key_moments.map(m => <div className="ai-evidence" key={m.event_id}><small>Evidence · {m.event_id}</small><p>{m.why_it_mattered}</p></div>)}<p className="tactic-change">{r.narrative.tactical_note}</p></>}{r.issues.length > 0 && <details className="cache-secondary"><summary>Why the answer was withheld</summary><ul>{r.issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul></details>}</article>)}
      <details className="cache-secondary"><summary>Shared recorded evidence</summary>{result.evidence.map(e => <div className="ai-evidence" key={e.event_id}><strong>{e.position}</strong><p>{e.fact}</p><small>{e.event_id}</small></div>)}<small>Prompt fingerprint: {result.prompt_sha256.slice(0, 16)}</small></details>
    </div>}
    <p className="cache-note">Repeated successful or factually rejected comparisons reuse a separate server cache for the same window. Provider errors remain retryable. No answer automatically replaces the production recap.</p>
  </>;
}
