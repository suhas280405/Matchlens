from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query, HTTPException, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from typing import Optional, Dict, Any

import os
from pathlib import Path

from .config import DEFAULT_MATCH_ID, DEMO_ENTRY_OVER, HIGHLIGHTS_VIDEO_PATH
from .engine.replay_feed import ReplayMatchFeed
from .engine.similarity import MatchTwinEngine
from .engine.models import DeliveryEvent, MatchTwinResult
from .data.db import DuckDBService
from .data.demo_cache import analyst_context
from .ai.gemini_service import GeminiService
from .ai.comparison import AIComparisonService, ComparisonRequest, ComparisonBusy, comparison_status
from .library import build_library, is_replay_available

from .catchup.checkpoints import CheckpointStore
from .catchup.events import state_at
from .catchup.models import CatchUpMode, CheckpointCreate
from .catchup.service import CatchUpService
from .sessions import BrowserSessionMiddleware, current_session

app = FastAPI(
    title="MatchLens API",
    description="AI-Powered Context Companion for Live IPL Viewing",
    version="1.0.0"
)

# CORS configuration - allow the Vercel frontend origin
# In production, this will be overridden by the Render deploy environment
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "*")
app.add_middleware(BrowserSessionMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN] if FRONTEND_ORIGIN != "*" else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Singleton service instances with lazy fallback
feed: Optional[ReplayMatchFeed] = None
similarity_engine: Optional[MatchTwinEngine] = None
db_service: Optional[DuckDBService] = None
ai_service: Optional[GeminiService] = None
catchup_service: Optional[CatchUpService] = None
comparison_service = AIComparisonService()


def get_feed() -> ReplayMatchFeed:
    session = current_session.get()
    if session is not None:
        return session.feed
    global feed
    if feed is None:
        feed = ReplayMatchFeed(match_id=DEFAULT_MATCH_ID)
    return feed


def get_db() -> DuckDBService:
    global db_service
    if db_service is None:
        db_service = DuckDBService()
    return db_service


async def get_control_feed(
    stream_id: Optional[str] = Header(None, alias="X-MatchLens-Stream"),
    generation: Optional[int] = Header(None, alias="X-MatchLens-Generation"),
) -> ReplayMatchFeed:
    f = get_feed()
    if ((stream_id is not None and stream_id != f.stream_id)
            or (generation is not None and generation != f.generation)):
        raise HTTPException(status_code=409, detail="Replay changed; refresh before controlling it.")
    return f


def get_similarity() -> MatchTwinEngine:
    global similarity_engine
    if similarity_engine is None:
        similarity_engine = MatchTwinEngine()
    return similarity_engine


def get_ai() -> GeminiService:
    global ai_service
    if ai_service is None:
        ai_service = GeminiService()
    return ai_service


def get_catchup() -> CatchUpService:
    session = current_session.get()
    if session is not None:
        return session.catchup
    global catchup_service
    if catchup_service is None:
        catchup_service = CatchUpService(checkpoints=CheckpointStore())
    return catchup_service


def get_viewer(viewer: str = Header("demo", alias="X-MatchLens-Viewer")):
    session = current_session.get()
    return session.identity if session is not None else viewer


@app.on_event("startup")
async def startup_event():
    get_feed()
    get_similarity()
    get_db()
    get_ai()
    get_catchup()


@app.get("/api/health")
def health_check():
    f = get_feed()
    return {
        "status": "healthy",
        "current_match_id": f.match_id,
        "is_playing": f.is_playing,
        "current_ball_index": f.current_index,
        "total_deliveries": len(f.deliveries),
    }


@app.get("/api/matches")
def list_available_matches(limit: int = 25):
    return get_db().list_matches(limit=limit)


@app.get("/api/library")
def get_match_library():
    """Curated discovery shelves, facets and a replay-verified catalog."""
    return build_library()


@app.post("/api/simulation/select-match")
async def select_match(match_id: str = Query(...)):
    global feed
    if not is_replay_available(match_id):
        raise HTTPException(
            status_code=404,
            detail=f"No replay is bundled for match {match_id}.",
        )
    f = get_feed()
    f.pause()
    replacement = ReplayMatchFeed(match_id=match_id)
    # Keep connected viewers attached when replacing the replay feed.
    replacement.connected_clients = f.connected_clients
    f.connected_clients = set()
    session = current_session.get()
    if session is not None:
        session.feed = replacement
    else:
        feed = replacement
    state = replacement.snapshot()
    await replacement.broadcast({"type": "STATE_RESET", "state": state})
    entry = {"over": DEMO_ENTRY_OVER, "innings": 2} if match_id == DEFAULT_MATCH_ID else None
    return {"status": "match_loaded", "match_id": match_id, "state": state, "demo_entry": entry}


@app.post("/api/simulation/play")
async def play_simulation(f: ReplayMatchFeed = Depends(get_control_feed)):
    f.play()
    state = f.snapshot()
    await f.broadcast({"type": "PLAYBACK_UPDATE", "state": state})
    return {"status": "playing" if state["replay"]["is_playing"] else "paused", "speed": f.speed_multiplier, "state": state}


@app.post("/api/simulation/pause")
async def pause_simulation(f: ReplayMatchFeed = Depends(get_control_feed)):
    f.pause()
    state = f.snapshot()
    await f.broadcast({"type": "PLAYBACK_UPDATE", "state": state})
    return {"status": "paused", "state": state}


@app.post("/api/simulation/step")
async def step_simulation(pause: bool = Query(False), f: ReplayMatchFeed = Depends(get_control_feed)):
    if pause:
        f.pause()
    delivery = f.step_next()
    state = f.snapshot()
    if delivery:
        payload = {
            "type": "BALL_UPDATE",
            "delivery": delivery.model_dump(),
            "state": state,
        }
        await f.broadcast(payload)
    else:
        await f.broadcast({"type": "PLAYBACK_UPDATE", "state": state})
    return {"delivery": delivery, "state": state}


@app.post("/api/simulation/jump")
async def jump_to_over(over: int = Query(...), innings: int = Query(2), f: ReplayMatchFeed = Depends(get_control_feed)):
    f.pause()
    f.jump_to_over(target_over=over, target_innings=innings)
    state = f.snapshot()
    await f.broadcast({"type": "STATE_RESET", "state": state})
    return {"status": "jumped", "over": over, "innings": innings, "state": state}


@app.post("/api/simulation/speed")
async def set_simulation_speed(multiplier: float = Query(...), f: ReplayMatchFeed = Depends(get_control_feed)):
    f.set_speed(multiplier)
    state = f.snapshot()
    await f.broadcast({"type": "PLAYBACK_UPDATE", "state": state})
    return {"status": "speed_updated", "multiplier": f.speed_multiplier, "state": state}


@app.post("/api/simulation/reset")
async def reset_simulation(f: ReplayMatchFeed = Depends(get_control_feed)):
    f.pause()
    f.reset()
    state = f.snapshot()
    await f.broadcast({"type": "STATE_RESET", "state": state})
    return {"status": "reset", "state": state}


@app.get("/api/matches/current/state")
async def get_current_match_state():
    return get_feed().snapshot()


@app.get("/api/matches/current/catchup")
async def get_catchup_summary(mode: str = Query("normal")):
    state = get_feed().get_current_state()
    return await get_ai().generate_catchup_summary(state, mode=mode)


@app.get("/api/matches/current/match-twin")
def get_match_twin_analysis():
    state = get_feed().get_current_state()
    if state.current_innings != 2 or state.runs_needed is None:
        return MatchTwinResult(
            note="Match Twin becomes available once the chase starts.",
            similar_matches=[],
        )

    return get_similarity().find_similar_situations(
        balls_remaining=state.balls_remaining,
        wickets_lost=state.wickets,
        runs_needed=state.runs_needed,
        rrr=state.rrr or 0.0,
        venue=state.venue,
        limit=3,
        exclude_match_id=state.match_id,
        before_date=state.match_date or None,
    )


@app.get("/api/matches/current/head-to-head")
def get_head_to_head_stats(batter: str = Query(...), bowler: str = Query(...)):
    return get_db().get_head_to_head(batter=batter, bowler=bowler)


@app.get("/api/matches/current/analyst-cache")
def get_analyst_demo_cache():
    f = get_feed()
    try:
        return analyst_context(f.match_id, f.current_index)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Analyst demo cache is not prepared for this match")


@app.post("/api/matches/current/moment-explainer")
async def explain_specific_moment(delivery: DeliveryEvent):
    f = get_feed()
    if delivery.match_id != f.match_id:
        raise HTTPException(status_code=400, detail="Moment belongs to another match")
    index = next((i for i, d in enumerate(f.deliveries[:f.current_index])
                  if (d.innings, d.over, d.ball) == (delivery.innings, delivery.over, delivery.ball)), None)
    if index is None:
        raise HTTPException(status_code=404, detail="Delivery has not been replayed")
    delivery = f.deliveries[index]
    state = state_at(f.match_info, f.deliveries, index + 1)
    h2h = get_db().get_head_to_head(delivery.batter, delivery.bowler)
    return await get_ai().explain_moment(delivery, state, h2h)


@app.get("/api/matches/current/deliveries")
def get_all_match_deliveries():
    return get_feed().deliveries


@app.get("/api/ai/comparison-status")
def get_comparison_status():
    return comparison_status()


@app.post("/api/matches/current/ai-comparison")
async def compare_ai_providers(request: ComparisonRequest):
    f = get_feed()
    if (request.match_id != f.match_id or request.stream_id != f.stream_id
            or request.generation != f.generation):
        raise HTTPException(409, "Replay changed. Refresh before comparing.")
    if not 0 <= request.from_index < request.to_index <= f.current_index:
        raise HTTPException(400, "Choose a non-empty window within replayed deliveries.")
    try:
        session = current_session.get()
        service = session.comparison if session is not None else comparison_service
        return await service.compare(f, request)
    except ComparisonBusy:
        raise HTTPException(429, "Another AI comparison is running. Try again shortly.")


# ---------------------------------------------------------------------------
# Adaptive AI Match Catch-Up
#
# One pipeline, three capabilities: get up to speed, since last checked, and
# the turning point explorer. All facts come from the deterministic engine; the
# narrative layer is validated against them before it is returned.
# ---------------------------------------------------------------------------

@app.get("/api/matches/current/catch-up")
async def get_adaptive_catch_up(
    mode: CatchUpMode = Query("get_me_up_to_speed"),
    checkpoint_id: Optional[str] = Query(None),
    from_index: Optional[int] = Query(None, ge=0),
    to_index: Optional[int] = Query(None, ge=0),
    refresh: bool = Query(False),
    viewer: str = Depends(get_viewer),
):
    """Manual, cached catch-up card.

    ``from_index``/``to_index`` are the reference start and end of the window
    (defaults: the saved checkpoint or match start, and the current replay
    position). ``refresh=true`` is the manual refresh button and bypasses the
    cache; every other request reuses the stored card.
    """
    return await get_catchup().build_card(
        get_feed(),
        mode=mode,
        checkpoint_id=checkpoint_id,
        viewer_key=viewer,
        from_index=from_index,
        to_index=to_index,
        refresh=refresh,
    )


@app.get("/api/matches/current/turning-points")
def list_turning_points(
    limit: int = Query(5, ge=1, le=12),
    from_index: int = Query(0, ge=0),
    to_index: Optional[int] = Query(None, ge=0),
):
    return get_catchup().turning_points(
        get_feed(), limit=limit, from_index=from_index, to_index=to_index
    )


@app.get("/api/matches/current/turning-points/{event_id}")
def get_turning_point(
    event_id: str,
    from_index: int = Query(0, ge=0),
    to_index: Optional[int] = Query(None, ge=0),
):
    detail = get_catchup().turning_point(
        get_feed(), event_id, from_index=from_index, to_index=to_index
    )
    if detail is None:
        raise HTTPException(
            status_code=404,
            detail=f"No turning point '{event_id}' exists at the current replay position.",
        )
    return detail


@app.get("/api/checkpoints")
def list_viewing_checkpoints(
    match_id: Optional[str] = Query(None),
    limit: int = Query(20, ge=1, le=100),
    viewer: str = Depends(get_viewer),
):
    return get_catchup().checkpoints.list(
        match_id=match_id, viewer_key=viewer, limit=limit
    )


@app.post("/api/checkpoints", status_code=201)
def create_viewing_checkpoint(
    payload: CheckpointCreate,
    viewer: str = Depends(get_viewer),
):
    f = get_feed()
    match_id = payload.match_id or f.match_id
    if match_id != f.match_id:
        raise HTTPException(
            status_code=400,
            detail="Checkpoints can only be saved for the match currently loaded in the replay feed.",
        )

    index = f.current_index if payload.delivery_index is None else int(payload.delivery_index)
    index = max(0, min(index, len(f.deliveries)))
    state = f.get_current_state() if index == f.current_index else state_at(
        f.match_info, f.deliveries, index
    )
    last_delivery = f.deliveries[index - 1] if index > 0 else None

    return get_catchup().checkpoints.save(
        match_id=match_id,
        delivery_index=index,
        innings=state.current_innings,
        over_num=last_delivery.over if last_delivery else 0,
        ball_num=last_delivery.ball if last_delivery else 1,
        runs=state.runs,
        wickets=state.wickets,
        overs_completed=state.overs_completed,
        label=payload.label or f"Over {state.overs_completed}",
        viewer_key=viewer,
    )


@app.delete("/api/checkpoints/{checkpoint_id}")
def delete_viewing_checkpoint(
    checkpoint_id: str,
    viewer: str = Depends(get_viewer),
):
    return {
        "deleted": get_catchup().checkpoints.delete(checkpoint_id, viewer_key=viewer)
    }


@app.post("/api/simulation/seek")
async def seek_to_delivery(delivery_index: int = Query(..., ge=0), f: ReplayMatchFeed = Depends(get_control_feed)):
    """Delivery-level navigation used by the Turning Point Explorer."""
    index = max(0, min(delivery_index, len(f.deliveries)))
    f.pause()
    f.jump_to_delivery(index)
    state = f.snapshot()
    await f.broadcast(
        {"type": "STATE_RESET", "state": state, "delivery_index": index}
    )
    return {"status": "seeked", "delivery_index": index, "state": state}


@app.websocket("/ws/live")
async def live_websocket_endpoint(websocket: WebSocket):
    f = get_feed()
    await f.register_client(websocket)
    try:
        while True:
            # Keep connection open and receive optional client messages
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        get_feed().unregister_client(websocket)
    except Exception:
        get_feed().unregister_client(websocket)


@app.get("/api/media/highlights/1529297.mp4")
def get_flagship_highlights():
    if not HIGHLIGHTS_VIDEO_PATH.is_file():
        raise HTTPException(status_code=404, detail="Local highlights file is unavailable")
    return FileResponse(HIGHLIGHTS_VIDEO_PATH, media_type="video/mp4")


# Optional single-service deployment: API and WebSocket routes take precedence.
if os.getenv("SERVE_FRONTEND", "false").lower() == "true":
    frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
