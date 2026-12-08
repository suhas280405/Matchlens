import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchDeliveries } from '../services/api';
import { deliveryPosition } from '../lib/matchView';
import { deliverySymbol, replayedOvers } from '../lib/replayedOvers';

export default function FeaturedOversStrip({ state, onInspect, commentary }) {
  const [recording, setRecording] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const scroll = useRef(null);
  const follow = useRef(true);
  const stream = `${state.match_id}:${state.replay.stream_id}`;
  const epoch = `${stream}:${state.replay.generation}`;
  useEffect(() => {
    const controller = new AbortController();
    fetchDeliveries({ signal: controller.signal }).then(deliveries => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(deliveries) || deliveries.some(d => d.match_id !== state.match_id)) throw new Error('Replay changed. Reload over history.');
      setRecording({ stream, deliveries });
      setError('');
    }).catch(err => { if (!controller.signal.aborted) setError(err.message || 'Could not load earlier overs.'); });
    return () => controller.abort();
  }, [stream, state.match_id, retry]);
  const overs = useMemo(() => replayedOvers(recording?.stream === stream ? recording.deliveries : null, state)
    ?? (state.recent_overs || []).map(over => ({ ...over, innings: state.current_innings,
      legal: over.deliveries.filter(d => !['wides', 'noballs'].includes(d.extra_type)).length })),
  [recording, stream, state]);
  const position = state.replay.position;
  useEffect(() => { follow.current = true; }, [epoch]);
  useEffect(() => {
    if (follow.current && scroll.current) scroll.current.scrollLeft = scroll.current.scrollWidth;
  }, [position, overs.length, epoch]);
  const move = direction => scroll.current?.scrollBy({ left: direction * scroll.current.clientWidth * .8 });

  return <div className="mlw-over-history">
    <div className="mlw-history-heading"><strong>Over history</strong><span>Scroll through completed overs</span>
      <button className="mlw-icon" aria-label="Earlier overs" onClick={() => move(-1)}><ChevronLeft size={16} aria-hidden="true" /></button>
      <button className="mlw-icon" aria-label="Later overs" onClick={() => move(1)}><ChevronRight size={16} aria-hidden="true" /></button>
      <button onClick={() => { follow.current = true; if (scroll.current) scroll.current.scrollLeft = scroll.current.scrollWidth; }}>Latest</button>
    </div>
    {error && <p role="status" className="mlw-history-error">{error} <button onClick={() => setRetry(v => v + 1)}>Reload over history</button></p>}
    <div ref={scroll} className="mlw-over-scroll" tabIndex={0} role="region" aria-label="Replayed overs, scroll horizontally"
      onScroll={event => { const el = event.currentTarget; follow.current = el.scrollWidth - el.clientWidth - el.scrollLeft < 32; }}>
      {overs.map((over, index) => <section className={`mlw-history-over${index === overs.length - 1 ? ' current' : ''}`} key={`${over.innings}-${over.over_num}`} aria-label={`Innings ${over.innings}, over ${over.over_num + 1}`}>
        <div className="mlw-history-over-heading"><strong>Innings {over.innings} · Over {over.over_num + 1}</strong><span>{over.runs} runs{over.wickets ? ` · ${over.wickets}w` : ''} · {over.legal >= 6 ? 'completed' : 'in progress'}</span></div>
        <div className="mlw-history-balls">{over.deliveries.map(delivery => <button key={delivery.ball} className={`mlw-ball${delivery.is_wicket ? ' wicket' : delivery.runs_batter >= 4 ? ' boundary' : ''}`}
          aria-label={`Inspect innings ${delivery.innings}, ${deliveryPosition(delivery)}: ${delivery.ball_text}`}
          onClick={() => onInspect({ ...delivery, position_label: deliveryPosition(delivery) })}><strong>{deliverySymbol(delivery)}</strong><small>{deliveryPosition(delivery)}</small></button>)}
          {Array.from({ length: Math.max(0, 6 - over.legal) }, (_, i) => <span key={`pending-${i}`} className="mlw-ball pending" aria-label={`Ball ${over.legal + i + 1}, not yet bowled`}><strong>–</strong><small>Ball {over.legal + i + 1}</small></span>)}
        </div>
      </section>)}
      {!overs.length && <p className="mlw-history-empty">Advance the simulator to see the first over.</p>}
    </div>
    <p className={`mlw-history-commentary${state.status === 'COMPLETED' ? ' result' : ''}`}>{commentary}</p>
  </div>;
}
