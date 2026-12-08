import React, { useState, useEffect, useCallback, useRef } from 'react';

import Splash from './components/Splash';

import Library from './components/Library';

import BroadcastBar from './components/BroadcastBar';

import BroadcastStage from './components/BroadcastStage';

import TransportBar from './components/TransportBar';

import TimelineScrubber from './components/TimelineScrubber';

import CompanionPanel from './components/CompanionPanel';

import MomentInspector from './components/MomentInspector';

import HighlightPlayer from './components/HighlightPlayer';
import FeaturedWatch from './components/FeaturedWatch';
import useFeaturedReplay from './services/useFeaturedReplay';



import {

  fetchCurrentState,

  fetchCatchUpCard,

  fetchCheckpoints,

  saveViewingCheckpoint,

  fetchCatchUpSummary,

  fetchMatchTwin,

  fetchHeadToHead,

  fetchMatchLibrary,

  fetchDeliveries,

  selectMatch,

  simulationPlay,

  simulationPause,

  simulationStep,

  simulationJump,

  simulationSetSpeed,

  simulationReset,

  createWebSocketConnection,

} from './services/api';



const YOUTUBE_VIDEO_ID = 'wuxyKi_Swks';

const YOUTUBE_MATCH_ID = '1370353';

const FALLBACK_ENTRY_OVER = 14;



// Where a replay should open: the start of the innings' final over, derived from

// the real delivery list. For the 2023 final that is over 14 of a 15-over chase;

// for a chase that finishes early it never lands past the finish.

async function findEntryPoint() {

  try {

    const deliveries = await fetchDeliveries();

    if (!Array.isArray(deliveries) || deliveries.length === 0) return null;

    const chase = deliveries.filter((delivery) => delivery.innings === 2);

    const relevant = chase.length > 0 ? chase : deliveries;

    const lastOver = relevant.reduce(

      (max, delivery) => Math.max(max, Number(delivery.over) || 0),

      0

    );

    return { over: lastOver, innings: chase.length > 0 ? 2 : 1 };

  } catch (err) {

    console.warn('Could not read the replay schedule:', err);

    return null;

  }

}



// Session-level flag: the splash plays once per app session, never again when

// the viewer returns to the library from a match.

let splashShownThisSession = false;



export default function App() {

  const [screen, setScreen] = useState(() =>

    splashShownThisSession ? 'library' : 'splash'

  );



  const [matchState, setMatchState] = useState(null);

  const [connectionError, setConnectionError] = useState(null);

  const [isConnecting, setIsConnecting] = useState(false);

  const [retryCount, setRetryCount] = useState(0);

  const [viewMode, setViewMode] = useState('normal');

  const [collapsed, setCollapsed] = useState(false);

  const [selectedMoment, setSelectedMoment] = useState(null);

  const [highlightClip, setHighlightClip] = useState(null);



  const [catchup, setCatchup] = useState(null);

  const [isCatchupLoading, setIsCatchupLoading] = useState(false);

  const [matchTwin, setMatchTwin] = useState(null);

  const [h2h, setH2h] = useState(null);



  // Adaptive AI Match Catch-Up state

  const [catchUpMode, setCatchUpMode] = useState('get_me_up_to_speed');

  const [catchUpCard, setCatchUpCard] = useState(null);

  const [isCatchUpLoading, setIsCatchUpLoading] = useState(false);

  const [catchUpError, setCatchUpError] = useState(null);

  const [checkpoints, setCheckpoints] = useState([]);

  const [isSavingCheckpoint, setIsSavingCheckpoint] = useState(false);

  // The checkpoint a windowed recap was built from, so Refresh rebuilds the

  // same reference window instead of silently falling back to the latest one.

  const [catchUpCheckpointId, setCatchUpCheckpointId] = useState(null);



  const [isPlaying, setIsPlaying] = useState(false);

  const [speed, setSpeed] = useState(1);

  const [activeMatch, setActiveMatch] = useState(null);

  const [openingMatchId, setOpeningMatchId] = useState(null);

  const [recentDeliveries, setRecentDeliveries] = useState([]);

  const [videoFailed, setVideoFailed] = useState(false);

  const [youtubeStatus, setYoutubeStatus] = useState('loading');



  const [library, setLibrary] = useState(null);

  const [isLibraryLoading, setIsLibraryLoading] = useState(true);

  const [libraryError, setLibraryError] = useState(null);



  const youtubeVideoId =

    matchState && String(matchState.match_id) === YOUTUBE_MATCH_ID ? YOUTUBE_VIDEO_ID : null;



  const videoRef = useRef(null);

  const youtubeRef = useRef(null);

  const lastVideoFractionRef = useRef(0);

  const initPromiseRef = useRef(null);

  const wasPlayingBeforeInspect = useRef(false);

  const catchupRequestRef = useRef(0);
  const analystRequestRef = useRef(0);
  const replayContextRef = useRef({ epoch: null, version: 0 });

  const receiveFeaturedState = useCallback((next) => {
    const epoch = `${next.replay.stream_id}:${next.replay.generation}`;
    if (replayContextRef.current.epoch !== epoch) {
      replayContextRef.current = { epoch, version: replayContextRef.current.version + 1 };
      catchupRequestRef.current += 1;
      setCatchup(null);
      setIsCatchupLoading(false);
      setCatchUpCard(null);
      setCatchUpError(null);
      setIsCatchUpLoading(false);
      setMatchTwin(null);
      setH2h(null);
    }
    replayContextRef.current.control = { stream: next.replay.stream_id, generation: next.replay.generation };
    setMatchState(next);
    setIsPlaying(next.replay.is_playing);
    setSpeed(next.replay.speed);
    // Rebuild from the authoritative visible window; HTTP/socket duplicates
    // cannot append the same ball twice, and reconnect needs no missed events.
    setRecentDeliveries((next.recent_overs || []).flatMap(over => over.deliveries || []).slice(-8));
  }, []);
  const featuredReplay = useFeaturedReplay(screen === 'match' && String(matchState?.match_id) === '1529297', receiveFeaturedState);



  const seekVideo = useCallback((fraction) => {

    const clamped = Math.max(0, Math.min(0.98, fraction));

    lastVideoFractionRef.current = clamped;



    const youtube = youtubeRef.current;

    if (youtube) youtube.seek(clamped);



    const video = videoRef.current;

    if (!video) return;

    const apply = () => {

      if (!Number.isFinite(video.duration) || video.duration <= 0) return;

      video.currentTime = Math.max(0, Math.min(video.duration * 0.98, video.duration * clamped));

    };

    if (video.readyState >= 1) apply();

    else video.addEventListener('loadedmetadata', apply, { once: true });

  }, []);



  // Backend health + current replay state, warmed while the splash is on screen.

  useEffect(() => {

    let alive = true;

    let retryTimer = null;



    if (!initPromiseRef.current) {

      initPromiseRef.current = fetchCurrentState();

    }



    setIsConnecting(true);

    initPromiseRef.current

      .then((state) => {

        if (!alive) return;

        setIsConnecting(false);

        if (!state) {

          setConnectionError('The replay feed returned an empty match state.');

          return;

        }

        setConnectionError(null);

        setMatchState((previous) => previous || state);

      })

      .catch((err) => {

        initPromiseRef.current = null;

        if (!alive) return;

        setIsConnecting(false);

        console.error('Initial state load failed:', err);

        setConnectionError(err?.message || 'Could not reach the MatchLens replay feed.');

        // Bounded exponential backoff, at most every 15 s, until it connects.

        const delay = Math.min(15000, 2000 * 2 ** Math.min(retryCount, 3));

        retryTimer = setTimeout(() => {

          if (alive) setRetryCount((value) => value + 1);

        }, delay);

      });



    return () => {

      alive = false;

      if (retryTimer) clearTimeout(retryTimer);

    };

  }, [seekVideo, retryCount]);



  const loadLibrary = useCallback(async () => {

    setIsLibraryLoading(true);

    try {

      const data = await fetchMatchLibrary();

      setLibrary(data);

      setLibraryError(null);

    } catch (err) {

      console.error('Failed to load the match library:', err);

      setLibraryError(err?.message || 'Could not load the replay library.');

    } finally {

      setIsLibraryLoading(false);

    }

  }, []);



  useEffect(() => {

    loadLibrary();

  }, [loadLibrary]);



  const handleRetryConnection = useCallback(() => {

    initPromiseRef.current = null;

    setConnectionError(null);

    setRetryCount((value) => value + 1);

  }, []);



  const handleSplashDone = useCallback(() => {

    splashShownThisSession = true;

    setScreen('library');

  }, []);



  const loadCatchup = useCallback(async () => {

    const requestId = ++catchupRequestRef.current;

    setIsCatchupLoading(true);

    try {

      const data = await fetchCatchUpSummary('normal');

      if (requestId === catchupRequestRef.current) setCatchup(data);

    } catch (err) {

      console.error('Failed to load catch-up:', err);

    } finally {

      if (requestId === catchupRequestRef.current) setIsCatchupLoading(false);

    }

  }, []);



  const loadAnalystData = useCallback(async (state) => {

    if (!state) return;

    const contextVersion = replayContextRef.current.version;
    const requestId = ++analystRequestRef.current;
    try {

      const [twinData, h2hData] = await Promise.allSettled([

        fetchMatchTwin(),

        state.striker && state.current_bowler

          ? fetchHeadToHead(state.striker.name, state.current_bowler.name)

          : Promise.resolve(null),

      ]);

      if (contextVersion !== replayContextRef.current.version || requestId !== analystRequestRef.current) return;
      // A failed matchup must not discard a successful history result.
      setMatchTwin(twinData.status === 'fulfilled' ? twinData.value : null);

      setH2h(h2hData.status === 'fulfilled' ? h2hData.value : null);

    } catch (err) {

      console.error('Failed to load analyst data:', err);

    }

  }, []);



  const loadCheckpoints = useCallback(async () => {

    try {

      const list = await fetchCheckpoints(matchState?.match_id);

      const saved = Array.isArray(list) ? list : [];

      setCheckpoints(saved);

      setCatchUpMode(saved.length ? 'since_last_checked' : 'get_me_up_to_speed');

      setCatchUpCard(null);

      setCatchUpCheckpointId(saved[0]?.checkpoint_id || null);

    } catch (err) {

      console.error('Failed to load viewing checkpoints:', err);

    }

  }, [matchState?.match_id]);



  // Manual generation only. `force` is the Refresh button; everything else

  // reuses the backend's cached card for the same reference window.

  const loadCatchUpCard = useCallback(

    async (nextMode, { force = false, checkpointId = null } = {}) => {

      const requestedMode = nextMode || 'get_me_up_to_speed';
      const contextVersion = replayContextRef.current.version;

      setIsCatchUpLoading(true);

      setCatchUpError(null);

      setCatchUpCheckpointId(checkpointId);

      try {

        const card = await fetchCatchUpCard(requestedMode, checkpointId, { refresh: force });

        if (contextVersion === replayContextRef.current.version) setCatchUpCard(card);

      } catch (err) {

        console.error('Failed to build the catch-up card:', err);

        if (contextVersion === replayContextRef.current.version) setCatchUpError(err?.message || 'Could not build the catch-up card.');

      } finally {

        if (contextVersion === replayContextRef.current.version) setIsCatchUpLoading(false);

      }

    },

    []

  );



  const latestCheckpointId = checkpoints[0]?.checkpoint_id || null;



  const handleCatchUpMode = useCallback(

    (nextMode) => {

      setCatchUpMode(nextMode);

      setCatchUpCard(null);

      setCatchUpError(null);

      setCatchUpCheckpointId(nextMode === 'since_last_checked' ? latestCheckpointId : null);

    },

    [latestCheckpointId, loadCatchUpCard]

  );



  const handleSaveCheckpoint = useCallback(async () => {

    if (!matchState) return;

    setIsSavingCheckpoint(true);

    try {

      await saveViewingCheckpoint({

        label: `Over ${Number(matchState.overs_completed || 0).toFixed(1)}`,

      });

      await loadCheckpoints();

    } catch (err) {

      console.error('Could not save the viewing checkpoint:', err);

    } finally {

      setIsSavingCheckpoint(false);

    }

  }, [matchState, loadCheckpoints]);



  // Opening a match loads the saved checkpoints only. The catch-up card is

  // built when the viewer presses the button, so no tokens are spent until

  // they ask for a briefing.

  useEffect(() => {

    if (screen !== 'match' || !matchState) return;

    loadCheckpoints();

  }, [screen, matchState?.match_id, loadCheckpoints]);



  // A seek starts a new generation and clears the old intelligence. Reload it
  // for that cursor, and keep ordinary delivery updates aligned as well.

  useEffect(() => {

    if (screen !== 'match' || !matchState) return;

    if (viewMode === 'analyst') loadAnalystData(matchState);

  }, [screen, viewMode, matchState?.match_id, matchState?.replay?.stream_id,
    matchState?.replay?.generation, matchState?.replay?.position,
    matchState?.current_innings, matchState?.legal_balls_bowled, loadAnalystData]);



  // Live replay stream, open only while a replay is on screen. Leaving the

  // match closes the socket, which also cancels its reconnection loop.

  useEffect(() => {

    if (screen !== 'match' || String(matchState?.match_id) === '1529297') return undefined;



    const socket = createWebSocketConnection(

      (msg) => {

        if (msg.type === 'INIT_STATE') {

          setMatchState(msg.state || msg.data);

        } else if (msg.type === 'BALL_UPDATE') {

          setMatchState(msg.state);

          if (msg.delivery) {

            setRecentDeliveries((prev) => [...prev, msg.delivery].slice(-8));

          }

        } else if (msg.type === 'STATE_RESET') {

          setMatchState(msg.state);

          setRecentDeliveries([]);

        }

      },

      () => console.log('MatchLens live feed connected'),

      () => console.log('MatchLens live feed disconnected')

    );



    return () => {

      if (socket) socket.close();

    };

  }, [screen, matchState?.match_id]);



  useEffect(() => {

    if (matchState?.status === 'COMPLETED') setIsPlaying(false);

  }, [matchState?.status]);



  // Replay transport -> highlight feed

  useEffect(() => {

    if (youtubeStatus === 'ready') {

      const youtube = youtubeRef.current;

      youtube?.setRate(speed);

      if (isPlaying) youtube?.play();

      else youtube?.pause();

      videoRef.current?.pause();

      return;

    }



    const video = videoRef.current;

    if (!video) return;

    video.playbackRate = Math.min(speed, 2);

    if (isPlaying) {

      const attempt = video.play();

      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});

    } else {

      video.pause();

    }

  }, [isPlaying, speed, videoFailed, youtubeStatus]);



  // Collapse shortcut

  useEffect(() => {

    const handleKey = (event) => {

      if (selectedMoment) return;

      const tag = event.target?.tagName;

      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (event.key === 'c' || event.key === 'C') {

        setCollapsed((value) => !value);

      }

    };

    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);

  }, [selectedMoment]);



  // Only the CSK v GT demo has a mapped highlight feed.

  useEffect(() => {

    if (!youtubeVideoId) setYoutubeStatus('disabled');

  }, [youtubeVideoId]);



  // Browsers can pause background media; resume on return if the replay is live

  useEffect(() => {

    const handleVisibility = () => {

      if (document.visibilityState !== 'visible' || !isPlaying || screen !== 'match') return;

      if (youtubeStatus === 'ready') {

        youtubeRef.current?.play();

        return;

      }

      const video = videoRef.current;

      if (video && video.paused) {

        const attempt = video.play();

        if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});

      }

    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => document.removeEventListener('visibilitychange', handleVisibility);

  }, [isPlaying, youtubeStatus, screen]);



  const handlePlay = useCallback(async () => {

    setIsPlaying(true);

    try {

      await simulationPlay();

    } catch (err) {

      console.error('Play failed:', err);

    }

  }, []);



  const handlePause = useCallback(async () => {

    setIsPlaying(false);

    try {

      await simulationPause();

    } catch (err) {

      console.error('Pause failed:', err);

    }

  }, []);



  const handleTogglePlay = useCallback(() => {

    if (isPlaying) handlePause();

    else handlePlay();

  }, [isPlaying, handlePause, handlePlay]);



  const handleStep = async () => {

    try {

      const res = await simulationStep();

      if (res && res.state) setMatchState(res.state);

    } catch (err) {

      console.error('Step failed:', err);

    }

  };



  const handleJump = async (over, innings) => {

    try {

      const res = await simulationJump(over, innings);

      if (res && res.state) {

        setMatchState(res.state);

        setIsPlaying(false);

        setRecentDeliveries([]);

        seekVideo(Math.min(1, over / 20));

      }

    } catch (err) {

      console.error('Jump failed:', err);

    }

  };



  const handleSpeedChange = async (nextSpeed) => {

    setSpeed(nextSpeed);

    try {

      await simulationSetSpeed(nextSpeed);

    } catch (err) {

      console.error('Speed change failed:', err);

    }

  };



  const handleYouTubeReady = useCallback(() => {

    setYoutubeStatus('ready');

    const youtube = youtubeRef.current;

    youtube?.seek(lastVideoFractionRef.current);

    youtube?.setRate(speed);

    if (isPlaying) youtube?.play();

    else youtube?.pause();

  }, [isPlaying, speed]);



  const handleYouTubeError = useCallback((error) => {

    setYoutubeStatus('error');

    console.warn('The YouTube highlight feed is unavailable; using the local standby clip.', error);

  }, []);



  const handleYouTubeEnded = useCallback(() => {

    youtubeRef.current?.seek(0);

    if (isPlaying) youtubeRef.current?.play();

    else youtubeRef.current?.pause();

  }, [isPlaying]);



  const handleReset = async () => {

    try {

      const res = await simulationReset();

      if (res && res.state) setMatchState(res.state);

      setIsPlaying(false);

      setRecentDeliveries([]);

      setCatchup(null);

      seekVideo(0);

    } catch (err) {

      console.error('Reset failed:', err);

    }

  };



  // Open a library card: load the replay, then park it at the demo entry point

  // supplied by the backend, or the final over for other library matches.

  const handleOpenMatch = useCallback(

    async (match) => {

      if (!match || !match.replay_available) return;

      if (openingMatchId) return;



      setOpeningMatchId(String(match.match_id));

      setConnectionError(null);



      try {

        const res = await selectMatch(match.match_id);

        let nextState = res && res.state ? res.state : null;



        if (!nextState || (nextState.current_innings === 1 && !nextState.legal_balls_bowled)) {

          const entry = res?.demo_entry || (await findEntryPoint()) || {

            over: FALLBACK_ENTRY_OVER,

            innings: 2,

          };

          try {

            const jumped = await simulationJump(entry.over, entry.innings);

            if (jumped && jumped.state) nextState = jumped.state;

          } catch (err) {

            console.warn('Could not open the replay at the chase point:', err);

          }

        }



        if (!nextState) {

          setConnectionError('The replay feed returned an empty match state.');

          return;

        }



        setMatchState(nextState);

        setActiveMatch(match);

        setRecentDeliveries([]);

        setCatchup(null);

        setMatchTwin(null);

        setH2h(null);

        setSelectedMoment(null);

        setIsPlaying(false);

        setViewMode('normal');

        setCatchUpMode('get_me_up_to_speed');

        setCatchUpCard(null);

        setCheckpoints([]);

        setCollapsed(false);

        setScreen('match');

        seekVideo(Math.min(1, (nextState.legal_balls_bowled || 0) / 120));

      } catch (err) {

        console.error('Match selection failed:', err);

        setConnectionError(err?.message || 'Could not open this replay.');

      } finally {

        setOpeningMatchId(null);

      }

    },

    [openingMatchId, seekVideo]

  );



  // Leaving a replay: stop the simulation, stop both media elements, close the

  // inspector and detach the socket before the library is shown.

  const handleBackToLibrary = useCallback(() => {
    const control = replayContextRef.current.control;
    delete replayContextRef.current.control;
    replayContextRef.current.version += 1;
    catchupRequestRef.current += 1;

    setIsPlaying(false);

    setSelectedMoment(null);

    wasPlayingBeforeInspect.current = false;

    try {

      youtubeRef.current?.pause();

    } catch {

      // Player not ready.

    }

    try {

      videoRef.current?.pause();

    } catch {

      // No local video mounted.

    }

    setScreen('library');

    simulationPause(control ? { headers: {
      'X-MatchLens-Stream': control.stream,
      'X-MatchLens-Generation': String(control.generation),
    } } : undefined).catch(() => {});

  }, []);



  const handleSelectMoment = useCallback(

    (moment) => {

      setSelectedMoment(moment);

      if (isPlaying) {

        wasPlayingBeforeInspect.current = true;

        handlePause();

      } else {

        wasPlayingBeforeInspect.current = false;

      }

    },

    [isPlaying, handlePause]

  );



  const handleCloseMoment = useCallback(() => {

    setSelectedMoment(null);

    if (wasPlayingBeforeInspect.current) {

      wasPlayingBeforeInspect.current = false;

      handlePlay();

    }

  }, [handlePlay]);



  const catchUpPanel = {

    card: catchUpCard,

    onWatchHighlight: setHighlightClip,

    mode: catchUpMode,

    onModeChange: handleCatchUpMode,

    isLoading: isCatchUpLoading,

    error: catchUpError,

    onRefresh: () =>

      loadCatchUpCard(catchUpMode, {

        force: Boolean(catchUpCard),

        checkpointId: catchUpMode === 'since_last_checked'

          ? (catchUpCheckpointId || latestCheckpointId) : null,

      }),

    checkpoints,

    onSaveCheckpoint: handleSaveCheckpoint,

    isSavingCheckpoint,

  };



  if (screen === 'splash') {

    return <Splash onDone={handleSplashDone} />;

  }



  if (screen === 'library') {

    return (

      <Library

        library={library}

        isLoading={isLibraryLoading}

        error={libraryError}

        onRetry={loadLibrary}

        onOpenMatch={handleOpenMatch}

        openingMatchId={openingMatchId}

      />

    );

  }



  return (

    String(matchState?.match_id) === '1529297' ? <>
      <FeaturedWatch key={matchState.match_id} state={matchState} onBack={handleBackToLibrary}
        isPlaying={isPlaying} speed={speed} onPlay={featuredReplay.play} onPause={featuredReplay.pause}
        onStep={featuredReplay.step} onJump={featuredReplay.jump} onSpeedChange={featuredReplay.setSpeed} onReset={featuredReplay.reset}
        catchUp={catchUpPanel} matchTwin={matchTwin} h2h={h2h} onAnalysis={() => setViewMode('analyst')}
        catchup={catchup} isCatchupLoading={isCatchupLoading} onRefreshCatchup={loadCatchup}
        recentDeliveries={recentDeliveries} clipOpen={Boolean(highlightClip)}
        connectionError={connectionError} isConnecting={isConnecting} onRetry={handleRetryConnection}
        replayStatus={featuredReplay} />
    </> : <div className="broadcast-shell">

      <BroadcastBar state={matchState} match={activeMatch} onBack={handleBackToLibrary} />



      {connectionError && (

        <div className="connection-banner" role="alert">

          <div className="connection-banner-text">

            <strong>Replay feed unavailable</strong>

            <span>{connectionError}</span>

          </div>

          <button

            type="button"

            className="connection-retry"

            onClick={handleRetryConnection}

            disabled={isConnecting}

          >

            {isConnecting ? 'Connecting…' : 'Retry'}

          </button>

        </div>

      )}



      <main className={`broadcast-main${collapsed ? ' companion-is-collapsed' : ''}`}>

        <section className="stage-col" aria-label="Live broadcast">

          <BroadcastStage

            state={matchState}

            highlightClipOpen={Boolean(highlightClip)}

            videoRef={videoRef}

            isPlaying={isPlaying}

            onTogglePlay={handleTogglePlay}

            onLoadedMetadata={() => {

              if (matchState) seekVideo(Math.min(1, (matchState.legal_balls_bowled || 0) / 120));

            }}

            onVideoError={() => setVideoFailed(true)}

            videoFailed={videoFailed}

            youtubeRef={youtubeRef}

            youtubeVideoId={youtubeVideoId}

            youtubeStatus={youtubeStatus}

            onYouTubeReady={handleYouTubeReady}

            onYouTubeError={handleYouTubeError}

            onYouTubeEnded={handleYouTubeEnded}

          />



          <TransportBar

            independentVideo={String(matchState?.match_id) === '1529297'}

            isPlaying={isPlaying}

            speed={speed}

            onPlay={handlePlay}

            onPause={handlePause}

            onStep={handleStep}

            onJump={handleJump}

            onSpeedChange={handleSpeedChange}

            onReset={handleReset}

          />



          <TimelineScrubber state={matchState} onSelectMoment={handleSelectMoment} />

        </section>



        <CompanionPanel

          state={matchState}

          mode={viewMode}

          setMode={setViewMode}

          collapsed={collapsed}

          onToggleCollapse={() => setCollapsed((value) => !value)}

          catchup={catchup}

          isCatchupLoading={isCatchupLoading}

          onRefreshCatchup={loadCatchup}

          matchTwin={matchTwin}

          h2h={h2h}

          recentDeliveries={recentDeliveries}

          onSelectMoment={handleSelectMoment}

          catchUp={catchUpPanel}

        />

      </main>



      <MomentInspector moment={selectedMoment} state={matchState} onClose={handleCloseMoment}

        onWatchHighlight={setHighlightClip} />

      {highlightClip && <HighlightPlayer key={`${matchState?.match_id}-${highlightClip.delivery_index}`}

        clip={highlightClip} onClose={() => setHighlightClip(null)} />}

    </div>

  );

}

