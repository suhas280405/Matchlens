import React, { useEffect, useState } from 'react';
import { Aperture } from 'lucide-react';

// A short, full-screen introduction. The caller keeps a session-level flag so
// this only runs once per app session, never when returning from a replay.
export default function Splash({ onDone }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const fadeAt = reduced ? 220 : 1050;
    const total = reduced ? 420 : 1320;

    const fadeTimer = setTimeout(() => setLeaving(true), fadeAt);
    const doneTimer = setTimeout(onDone, total);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div
      className={`splash${leaving ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="MatchLens is starting. See beyond the score."
    >
      <div className="splash-grid" aria-hidden="true" />
      <div className="splash-glow" aria-hidden="true" />

      <div className="splash-mark" aria-hidden="true">
        <span className="splash-ring splash-ring-outer" />
        <span className="splash-ring splash-ring-inner" />
        <Aperture size={46} strokeWidth={1.3} className="splash-lens" />
      </div>

      <div className="splash-wordmark">
        Match<span>Lens</span>
      </div>
      <p className="splash-tagline">See beyond the score.</p>
    </div>
  );
}
