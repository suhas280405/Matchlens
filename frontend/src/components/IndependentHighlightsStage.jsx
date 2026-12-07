import React, { useEffect, useRef, useState } from 'react';
import { apiTarget } from '../services/api';
import { shortTeam } from '../lib/matchView';

// Deliberately owns its media ref: replay transport must never seek this video.
export default function IndependentHighlightsStage({ state, clipOpen }) {
  const mediaRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (clipOpen) mediaRef.current?.pause();
  }, [clipOpen]);

  return (
    <div className="independent-highlights-stage">
      <div className="independent-highlights-head">
        <strong>RCB vs MI · Match highlights</strong>
        <span>Independent video controls</span>
      </div>
      <video ref={mediaRef} controls playsInline preload="metadata"
        aria-label="RCB vs MI 2026 highlights video"
        src={`${apiTarget()}/api/media/highlights/1529297.mp4`}
        onError={() => setFailed(true)} />
      {failed && <p role="alert">The RCB–MI highlights could not load. Check the local video file and restart the backend.</p>}
      <p>Use Watch highlight on a mapped key moment to open its clip. Match replay controls below operate separately.</p>
      <div className="independent-tracker-score" aria-label="Independent match tracker score">
        <span>Match tracker</span>
        <strong>{shortTeam(state.batting_team)} {state.runs}/{state.wickets}</strong>
        <span>{Number(state.overs_completed).toFixed(1)} ov</span>
        {state.status === 'COMPLETED' ? <span>{state.winner} won</span> :
          state.runs_needed != null && <span>Need {state.runs_needed} off {state.balls_remaining} balls</span>}
      </div>
    </div>
  );
}
