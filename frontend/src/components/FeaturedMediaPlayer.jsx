import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { apiTarget } from '../services/api';
import { createHighlightSession } from '../lib/highlightSession';
import { createMediaPlayback, mediaTime } from '../lib/mediaPlayback';

// The element and controller stay mounted across Lens views and replay resets.
// The legacy/other-match media implementations are deliberately untouched.
export default function FeaturedMediaPlayer({ highlight, onReturn, actions, playerMessage }) {
  const videoRef = useRef(null);
  const controller = useRef(null);
  const clipVideo = useRef(null);
  const clipController = useRef(null);
  const session = useRef(null);
  const [clipMedia, setClipMedia] = useState(null);
  const [clipState, setClipState] = useState({ clip: null, error: '' });
  const [media, setMedia] = useState(null);

  useEffect(() => {
    const playback = createMediaPlayback(videoRef.current, setMedia);
    controller.current = playback;
    const clipPlayback = createMediaPlayback(clipVideo.current, setClipMedia);
    clipController.current = clipPlayback;
    const clips = createHighlightSession(videoRef.current, clipVideo.current, setClipState);
    session.current = clips;
    return () => { controller.current = null; session.current = null; clips.destroy(); clipPlayback.destroy(); playback.destroy(); };
  }, []);

  useEffect(() => { if (highlight) session.current?.enter(highlight); else session.current?.leave(); }, [highlight]);
  const current = clipState.clip ? clipMedia : media;
  const controls = () => clipState.clip ? clipController.current : controller.current;

  const failed = current?.failed;
  const playing = current && !current.paused;
  const playLabel = current?.pending ? 'Cancel starting footage' : playing ? 'Pause footage' : 'Play footage';
  const rangeStart = clipState.clip?.start || 0;
  const rangeEnd = clipState.clip?.end || current?.duration || 0;
  const percent = rangeEnd > rangeStart ? Math.max(0, Math.min(100, (current?.currentTime - rangeStart) / (rangeEnd - rangeStart) * 100)) : 0;
  const status = failed ? 'The RCB–MI footage could not load. Match context and simulation are still available.'
    : current?.message || clipState.error || playerMessage || (current?.loading ? current.ready ? 'Buffering footage…' : 'Loading footage…' : '');

  return <>
    <div className="mlw-video" aria-busy={Boolean(current?.loading)}>
      <video ref={videoRef} controls={!media} hidden={Boolean(clipState.clip)} playsInline preload="metadata"
        aria-label="RCB vs MI 2026 highlights video"
        src={`${apiTarget()}/api/media/highlights/1529297.mp4`} />
      <video ref={clipVideo} hidden={!clipState.clip} playsInline preload="none" aria-label="Selected match highlight"
        src={`${apiTarget()}/api/media/highlights/1529297.mp4`} />
      {clipState.clip && <div className="mlw-clip-label"><strong>{clipState.clip.title}</strong><small>Transcript-mapped timing</small><button onClick={() => session.current?.enter(clipState.clip)}>Replay highlight</button><button onClick={onReturn}>Return to match</button></div>}
      {current && current.paused && !current.pending && !failed && !status && <button className="mlw-center-play" onClick={() => controls()?.toggle()} aria-label="Play footage"><Play size={28} aria-hidden="true" /></button>}
      <div className="mlw-media-status" role="status" aria-live="polite" aria-atomic="true" hidden={!status}>
        {status}<span hidden={!failed && !current?.message}><button onClick={() => controls()?.retry()}>Reload footage</button></span>
      </div>
    </div>
    <div className="mlw-media-transport" role="group" aria-label="Footage playback controls">
      <input className="mlw-media-seek" type="range" min="0" max="100" step="0.1"
        value={percent} disabled={!current?.canSeek} aria-label="Seek footage"
        aria-valuetext={`${mediaTime(current?.currentTime ?? 0)} of ${mediaTime(current?.duration || NaN)}`}
        style={{ '--progress': `${percent}%` }}
        onChange={event => controls()?.seek(rangeStart + Number(event.target.value) / 100 * (rangeEnd - rangeStart))} />
      <div className="mlw-player-toolbar">
        <div className="mlw-media-buttons">
          <button className="mlw-icon" disabled={!current || failed} onClick={() => controls()?.toggle()} aria-label={playLabel} title={playLabel}>
            {playing && !current.pending ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
          </button>
          <button className="mlw-icon" onClick={() => controls()?.toggleMute()} disabled={!current} aria-label={current?.muted ? 'Unmute footage' : 'Mute footage'} title={current?.muted ? 'Unmute footage' : 'Mute footage'}>
            {current?.muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          </button>
          <span className="mlw-media-time" aria-hidden="true">{mediaTime(current?.currentTime ?? 0)} <span>/</span> {mediaTime(current?.duration || NaN)}</span>
          <span className="mlw-toolbar-note">Independent footage</span>
        </div>
        <div>{actions}</div>
      </div>
    </div>
  </>;
}
