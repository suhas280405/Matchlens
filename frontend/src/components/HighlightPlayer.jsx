import React, { useEffect, useRef, useState } from 'react';
import { apiTarget } from '../services/api';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export default function HighlightPlayer({ clip, onClose }) {
  const dialogRef = useRef(null);
  const videoRef = useRef(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    dialogRef.current?.showModal();
    return () => { dialogRef.current?.close(); };
  }, []);

  const startClip = () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = clip.start;
    video.play().catch(() => {}); // Native controls remain available if autoplay is blocked.
  };

  return (
    <dialog ref={dialogRef} className="highlight-dialog" aria-labelledby="highlight-title"
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation(); }}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="highlight-head">
        <h2 id="highlight-title">{clip.title}</h2>
        <button className="checkpoint-btn" onClick={onClose}>Close highlight</button>
      </div>
      <p>Match highlights · {clock(clip.start)}–{clock(clip.end)} · Transcript-mapped timing</p>
      <p>This clip plays independently. Your match position and checkpoint stay where they are.</p>
      <video ref={videoRef} controls playsInline preload="metadata"
        src={`${apiTarget()}/api/media/highlights/1529297.mp4`}
        onLoadedMetadata={startClip} onError={() => setError(true)}
        onTimeUpdate={() => {
          if (videoRef.current?.currentTime >= clip.end) videoRef.current.pause();
        }} />
      {error && <p role="alert">Highlights are unavailable. Check that the local video file is present and the backend is running.</p>}
      <button className="checkpoint-btn" disabled={error} onClick={startClip}>Replay this highlight</button>
    </dialog>
  );
}
