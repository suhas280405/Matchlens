import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BarChart3, Clock3, Expand, Minimize, FastForward, Play, Pause, RotateCcw, SkipForward, Sparkles, X } from 'lucide-react';
import { highlightForMoment } from '../lib/highlightClips';
import FeaturedMediaPlayer from './FeaturedMediaPlayer';
import FeaturedOversStrip from './FeaturedOversStrip';
import useFeaturedAssistance from '../services/useFeaturedAssistance';
import CatchUpCard from './CatchUpCard';
import AnalystFeed from './AnalystFeed';
import NormalFeed from './NormalFeed';
import TimelineScrubber from './TimelineScrubber';
import { deliveryPosition, equationText, oversLabel, shortTeam } from '../lib/matchView';
import './featured-watch.css';

// Presentation for the featured match. Replay/media services remain owned by
// their existing controllers; this component owns only Lens navigation.
export default function FeaturedWatch({ state, onBack, isPlaying, speed, onPlay, onPause,
  onStep, onJump, onSpeedChange, onReset, matchTwin, h2h, onAnalysis,
  catchup, isCatchupLoading, onRefreshCatchup, recentDeliveries,
  connectionError, isConnecting, onRetry, replayStatus }) {
  const [lensOpen, setLensOpen] = useState(false);
  const [highlight, setHighlight] = useState(null);
  const [advancedVisited, setAdvancedVisited] = useState(false);
  const highlightOpener = useRef(null);
  const [analysisVisited, setAnalysisVisited] = useState(false);
  const [view, setView] = useState('home');
  const [history, setHistory] = useState([]);
  const [moment, setMoment] = useState(null);
  const [playerMessage, setPlayerMessage] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenPending, setFullscreenPending] = useState(false);
  const fullscreenBusy = useRef(false);
  const roomRef = useRef(null);
  const lensRef = useRef(null);
  const headingRef = useRef(null);
  const triggerRef = useRef(null);
  const openerRef = useRef(null);
  const closeRef = useRef(null);
  const complete = state.status === 'COMPLETED';
  const chasing = state.current_innings === 2 && state.target != null;
  const over = state.recent_overs?.at(-1);
  const deliveries = over?.deliveries || [];
  const latest = deliveries.at(-1);
  const result = complete ? `${state.winner || 'Match'}${state.winner ? ' won' : ' complete'}` : null;
  const replayEpoch = `${state.replay?.stream_id}:${state.replay?.generation}`;
  const controlsDisabled = replayStatus.connection !== 'connected' || Boolean(replayStatus.pending);
  const simulationLabel = replayStatus.pending ? `${replayStatus.pending}…`
    : replayStatus.connection !== 'connected' ? `${replayStatus.connection === 'unavailable' ? 'Unavailable' : replayStatus.connection === 'reconnecting' ? 'Reconnecting' : 'Connecting'}…`
      : complete ? 'Complete' : isPlaying ? 'Playing' : 'Paused';

  const openLens = (next = view, selected = null, opener = null) => {
    openerRef.current = opener || triggerRef.current;
    if (selected) setMoment({ ...selected, replayEpoch });
    if (next !== view) { setHistory(next === 'home' ? [] : ['home']); setView(next); }
    setLensOpen(true);
    if (next === 'advanced') setAdvancedVisited(true);
    if (next === 'analysis') { setAnalysisVisited(true); onAnalysis(); }
    requestAnimationFrame(() => {
      closeRef.current?.focus({ preventScroll: true });
      if (window.matchMedia('(max-width:850px)').matches) lensRef.current?.scrollIntoView({ block: 'start' });
    });
  };
  const closeLens = () => {
    setLensOpen(false);
    const opener = openerRef.current?.isConnected ? openerRef.current : triggerRef.current;
    opener?.focus({ preventScroll: true });
    if (window.matchMedia('(max-width:850px)').matches) opener?.scrollIntoView({ block: 'center' });
  };
  const navigate = (next) => {
    if (view === 'home' && next === 'moment') setMoment(latest ? { ...latest, replayEpoch } : null);
    setHistory(previous => [...previous, view]);
    setView(next);
    if (next === 'advanced') setAdvancedVisited(true);
    if (next === 'analysis') { setAnalysisVisited(true); onAnalysis(); }
    requestAnimationFrame(() => { headingRef.current?.focus({ preventScroll: true }); headingRef.current?.scrollIntoView({ block: 'nearest' }); });
  };
  const inspect = selected => openLens('moment', selected, document.activeElement);
  const chooseMode = next => {
    setHistory(next === 'analysis' ? ['home'] : []);
    setView(next);
    if (next === 'analysis') { setAnalysisVisited(true); onAnalysis(); }
    requestAnimationFrame(() => {
      headingRef.current?.focus({ preventScroll: true });
      headingRef.current?.scrollIntoView({ block: 'nearest' });
    });
  };

  useEffect(() => {
    const handleKey = event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.target?.closest('input,textarea,select,[contenteditable=true],dialog')) return;
      if (event.key === 'Escape' && lensOpen && !document.fullscreenElement) { event.preventDefault(); closeLens(); }
      if (event.key.toLowerCase() === 'l') { event.preventDefault(); if (lensOpen) closeLens(); else openLens(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  useEffect(() => {
    const sync = () => {
      setIsFullscreen(document.fullscreenElement === roomRef.current);
      setPlayerMessage('');
    };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const fullscreen = async () => {
    if (fullscreenBusy.current) return;
    fullscreenBusy.current = true;
    setFullscreenPending(true);
    try {
      if (document.fullscreenElement === roomRef.current) await document.exitFullscreen();
      else if (roomRef.current?.requestFullscreen && document.fullscreenEnabled) await roomRef.current.requestFullscreen();
      else throw new Error('Fullscreen unavailable');
      setPlayerMessage('');
    } catch { setPlayerMessage('Fullscreen is unavailable in this browser.'); }
    finally { fullscreenBusy.current = false; setFullscreenPending(false); }
  };
  const action = (Icon, title, detail, next) => <button className="mlw-action" onClick={() => navigate(next)}>
    <Icon size={18} aria-hidden="true" /><span>{title}{detail && <small>{detail}</small>}</span><ArrowRight size={16} aria-hidden="true" />
  </button>;
  const title = { home: 'Match context', catchup: 'What did I miss?', moment: 'Delivery context', equation: chasing ? 'Chase equation' : 'Scoring rate', analysis: 'Analyst mode', history: 'Recent overs', advanced: 'More match context' }[view];
  const selected = (moment?.replayEpoch === replayEpoch ? moment : null) || latest;
  const watchHighlight = clip => {
    const mapped = highlightForMoment(state.match_id, clip);
    if (mapped && mapped.delivery_index < state.replay.position) {
      if (!highlight) highlightOpener.current = document.activeElement;
      setHighlight({ clip, epoch: replayEpoch });
    }
  };
  const selectedClip = highlight?.epoch === replayEpoch ? highlight.clip : null;
  const momentClip = highlightForMoment(state.match_id, selected);
  const assistance = useFeaturedAssistance(state, lensOpen ? view : null, selected);

  return <div className="ml-watch">
    <header className="mlw-header">
      <button className="mlw-brand" disabled={Boolean(replayStatus.pending)} onClick={onBack} aria-label="MatchLens — back to match library"><span className="mlw-mark" aria-hidden="true"><i /></span>MatchLens<span className="mlw-period">.</span></button>
      <div className="mlw-match"><strong>{shortTeam(state.team1)} vs {shortTeam(state.team2)}</strong><span>Match 54</span><span className="mlw-dot" /><span>Simulated replay</span></div>
      <button className="mlw-library" disabled={Boolean(replayStatus.pending)} onClick={onBack}><ArrowLeft size={14} aria-hidden="true" />Library</button>
    </header>
    <main className="mlw-main">
      <h1 className="sr-only">RCB vs MI match replay</h1>
      {connectionError && <div className="mlw-error" role="alert">{connectionError}<button onClick={onRetry} disabled={isConnecting}>{isConnecting ? 'Connecting…' : 'Retry'}</button></div>}
      <section ref={roomRef} className={`mlw-room${lensOpen ? ' mlw-open' : ''}${view === 'analysis' ? ' mlw-analyst' : ''}`} aria-label="Match viewing experience">
        <div className="mlw-grid">
          <div className="mlw-player-column">
            <FeaturedMediaPlayer highlight={selectedClip} onReturn={() => { setHighlight(null); requestAnimationFrame(() => { const target = highlightOpener.current?.isConnected ? highlightOpener.current : triggerRef.current; target?.focus({ preventScroll: true }); }); }} playerMessage={playerMessage} actions={<>
              <button ref={triggerRef} className="mlw-lens-button" aria-controls="featured-lens" aria-expanded={lensOpen} onClick={() => lensOpen ? closeLens() : openLens()}><span className="mlw-small-lens" aria-hidden="true" />Lens<kbd>L</kbd></button>
              <button className="mlw-icon" onClick={fullscreen} disabled={fullscreenPending} aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} aria-pressed={isFullscreen}>{isFullscreen ? <Minimize size={18} aria-hidden="true" /> : <Expand size={18} aria-hidden="true" />}</button>
            </>} />
            <section className="mlw-simulator" aria-labelledby="mlw-simulator-title">
              <div className="mlw-simulator-toolbar">
                <div className="mlw-simulator-heading"><h2 id="mlw-simulator-title">Match simulator</h2><span role="status">{simulationLabel}</span></div>
                <fieldset className="mlw-controls" disabled={controlsDisabled} aria-label="Match simulator controls" aria-busy={Boolean(replayStatus.pending)}>
                  <button className="mlw-run" onClick={isPlaying ? onPause : onPlay} disabled={complete} aria-label={isPlaying ? 'Pause simulation' : 'Run simulation'}>{isPlaying ? <Pause size={16} /> : <Play size={16} />}{isPlaying ? 'Pause' : 'Run'}</button>
                  <button onClick={onStep} disabled={complete}><SkipForward size={16} />Next ball</button>
                  <button onClick={() => onJump(14, 2)} title="Jump to the start of over 15"><FastForward size={16} />Over 15</button>
                  <div className="mlw-speeds" role="group" aria-label="Simulation speed">{[1, 2, 5].map(rate => <button key={rate} aria-pressed={speed === rate} onClick={() => onSpeedChange(rate)} aria-label={`${rate}× simulation speed`}>{rate}×</button>)}</div>
                  <button className="mlw-icon" onClick={onReset} aria-label="Reset match simulation" title="Reset to the start of the match"><RotateCcw size={16} /></button>
                </fieldset>
              </div>
              <FeaturedOversStrip state={state} onInspect={inspect} commentary={result || (latest ? `${latest.bowler} to ${latest.batter}. ${latest.ball_text}.` : 'Select a delivered ball for match context.')} />
            </section>
          </div>
          <aside id="featured-lens" className="mlw-lens" ref={lensRef} hidden={!lensOpen} aria-label="MatchLens companion">
            <div className="mlw-lens-header"><span><span className="mlw-small-lens" aria-hidden="true" />Match Lens</span><button ref={closeRef} className="mlw-icon" onClick={closeLens} aria-label="Close Lens"><X size={18} /></button></div>
            <div className="mlw-lens-modes" role="group" aria-label="Lens mode">
              <button aria-pressed={view !== 'analysis'} onClick={() => chooseMode('home')}>Context</button>
              <button aria-pressed={view === 'analysis'} onClick={() => chooseMode('analysis')}><BarChart3 size={15} aria-hidden="true" />Analyst</button>
            </div>
            <div className="mlw-lens-content" key={replayEpoch}>
              {view !== 'home' && <button className="mlw-back" onClick={() => { setView(history.at(-1) || 'home'); setHistory(previous => previous.slice(0, -1)); requestAnimationFrame(() => { headingRef.current?.focus({ preventScroll: true }); headingRef.current?.scrollIntoView({ block: 'nearest' }); }); }}><ArrowLeft size={15} />Back</button>}
              <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
              {view === 'home' && <><p className="mlw-lead">{result || equationText(state)}</p><p className="mlw-intro">{shortTeam(state.batting_team)} {state.runs}/{state.wickets} after {oversLabel(state.overs_completed)} overs.</p>{action(Clock3, 'What did I miss?', 'A short match recap', 'catchup')}{action(Sparkles, 'Latest delivery', '', 'moment')}{action(BarChart3, chasing ? 'Chase equation' : 'Scoring rate', '', 'equation')}{action(BarChart3, 'Analyst mode', 'Players, tactics, matchups and charts', 'analysis')}</>}
              {view === 'catchup' && <><CatchUpCard variant="lens" state={state} card={assistance.card} mode={assistance.mode}
                onModeChange={assistance.changeMode} isLoading={assistance.busy || assistance.saving || assistance.loadingCheckpoints} error={assistance.error}
                onRefresh={assistance.build} checkpoints={assistance.checkpoints}
                onSaveCheckpoint={assistance.save} isSavingCheckpoint={assistance.saving} saveDisabled={assistance.busy || assistance.loadingCheckpoints}
                onWatchHighlight={watchHighlight} />
                {assistance.confirmation && <p role="status" className="mlw-detail">{assistance.confirmation}</p>}</>}
              {view === 'moment' && <>{selected ? <><p className="mlw-lead">{selected.bowler} to {selected.batter}</p><p className="mlw-intro">{selected.position_label || deliveryPosition(selected)} · {selected.ball_text}</p><p className="mlw-detail">Recorded delivery · footage continues unchanged</p>
                {momentClip && momentClip.delivery_index < state.replay.position && <button className="mlw-action" onClick={() => watchHighlight(momentClip)}>Watch highlight</button>}
                <button className="mlw-action" disabled={assistance.busy} onClick={assistance.explain}>{assistance.busy ? 'Explaining delivery…' : assistance.explanation ? 'Update explanation' : 'Explain this delivery'}</button>
                {assistance.error && <p role="alert">{assistance.error}</p>}
                {assistance.explanation && <div><p className="mlw-lead">{assistance.explanation.moment_headline}</p><p>{assistance.explanation.tactical_context}</p><p>{assistance.explanation.leverage_explanation}</p>{assistance.explanation.historical_note && <p className="mlw-detail">{assistance.explanation.historical_note}</p>}<p className="mlw-detail">AI interpretation of this recorded delivery</p></div>}
                {assistance.matchup && <p className="mlw-detail">Previous matchup: {assistance.matchup.runs_scored} runs from {assistance.matchup.balls_faced} balls; {assistance.matchup.dismissals} dismissals.</p>}
              </> : <p className="mlw-intro">Advance the simulator to explore a delivery.</p>}{action(Clock3, 'Recent overs', '', 'history')}{action(BarChart3, chasing ? 'Current chase equation' : 'Current scoring rate', '', 'equation')}</>}
              {view === 'equation' && <><p className="mlw-lead">{result || equationText(state)}</p><div className="mlw-equation"><span><strong>{Number((chasing ? state.rrr : state.crr) ?? 0).toFixed(2)}</strong><small>{chasing ? 'runs per over needed' : 'runs per over'}</small></span><span><strong>{state.balls_remaining}</strong><small>balls remaining</small></span></div><p className="mlw-intro">{shortTeam(state.batting_team)} {state.runs}/{state.wickets} · {oversLabel(state.overs_completed)} overs</p><p className="mlw-detail">{chasing ? `Target ${state.target} in ${state.overs_limit} overs` : `${state.overs_limit}-over innings`} · recorded match data</p>{action(BarChart3, 'Explore match analysis', 'Players, tactics and historical context', 'analysis')}</>}
              {analysisVisited && <div hidden={view !== 'analysis'}><AnalystFeed active={lensOpen && view === 'analysis'} state={state} matchTwin={matchTwin} h2h={h2h} />{action(Sparkles, 'More match context', 'Scoring pulse and recent insights', 'advanced')}</div>}
              {view === 'history' && <TimelineScrubber state={state} onSelectMoment={selectedMoment => { setMoment({ ...selectedMoment, replayEpoch }); navigate('moment'); }} />}
              {advancedVisited && <div hidden={view !== 'advanced'}><NormalFeed state={state} catchup={catchup} isCatchupLoading={isCatchupLoading} onRefreshCatchup={onRefreshCatchup} recentDeliveries={recentDeliveries} onSelectMoment={selectedMoment => { setMoment({ ...selectedMoment, replayEpoch }); navigate('moment'); }} /></div>}
            </div>
            <div className="mlw-lens-footer"><span className="mlw-dot" />Playback controls remain available</div>
          </aside>
        </div>
      </section>
      <div className="mlw-footer">{replayStatus.error || replayStatus.connection !== 'connected' ? <><span role="alert" title={replayStatus.error}>{replayStatus.error || 'Reconnecting to the replay feed. Footage remains independent.'}</span><button onClick={replayStatus.refresh} disabled={Boolean(replayStatus.pending)}>Refresh replay state</button></> : <><span>Recorded match data · independent footage</span><button onClick={() => openLens('home')}>Match context<ArrowRight size={13} /></button></>}</div>
    </main>
  </div>;
}
