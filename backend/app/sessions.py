"""Small in-process demo session registry; cricket logic lives in existing services."""
import time
from contextvars import ContextVar
from dataclasses import dataclass, field
from threading import RLock
from urllib.parse import parse_qs
from uuid import UUID

from starlette.responses import JSONResponse

from .ai.comparison import AIComparisonService
from .catchup.service import CatchUpService
from .config import DEFAULT_MATCH_ID
from .engine.replay_feed import ReplayMatchFeed


@dataclass
class DemoSession:
    identity: str
    feed: ReplayMatchFeed = field(default_factory=lambda: ReplayMatchFeed(DEFAULT_MATCH_ID))
    catchup: CatchUpService = field(default_factory=CatchUpService)
    comparison: AIComparisonService = field(default_factory=AIComparisonService)
    touched: float = field(default_factory=time.monotonic)
    active: int = 0


current_session = ContextVar('matchlens_demo_session', default=None)


class SessionRegistry:
    def __init__(self, max_sessions=32, idle_seconds=7200, clock=time.monotonic):
        self.sessions = {}
        self.max_sessions = max_sessions
        self.idle_seconds = idle_seconds
        self.clock = clock
        self.lock = RLock()

    def acquire(self, identity):
        with self.lock:
            now = self.clock()
            for key, session in list(self.sessions.items()):
                if not session.active and now - session.touched >= self.idle_seconds:
                    session.feed.pause()
                    del self.sessions[key]
            if identity not in self.sessions:
                if len(self.sessions) >= self.max_sessions:
                    raise RuntimeError('Demo sessions are busy. Please try again later.')
                self.sessions[identity] = DemoSession(identity)
            session = self.sessions[identity]
            session.active += 1
            session.touched = now
            return session

    def release(self, session):
        with self.lock:
            session.active -= 1
            session.touched = self.clock()


registry = SessionRegistry()


class BrowserSessionMiddleware:
    """ASGI middleware also covers sockets and propagates context into sync routes."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] not in ('http', 'websocket'):
            return await self.app(scope, receive, send)
        headers = dict(scope.get('headers', []))
        identity = headers.get(b'x-matchlens-session', b'').decode('ascii', errors='replace')
        if scope['type'] == 'websocket' and not identity:
            identity = parse_qs(scope.get('query_string', b'').decode()).get('session', [''])[0]
        if not identity:
            return await self.app(scope, receive, send)
        session = None
        try:
            try:
                identity = str(UUID(identity))
            except ValueError:
                raise ValueError('Invalid demo session ID.')
            session = registry.acquire(identity)
        except (ValueError, RuntimeError) as exc:
            if scope['type'] == 'websocket':
                await send({'type': 'websocket.close', 'code': 1008})
            else:
                await JSONResponse({'detail': str(exc)}, status_code=400 if isinstance(exc, ValueError) else 503)(scope, receive, send)
            return
        token = current_session.set(session)
        try:
            await self.app(scope, receive, send)
        finally:
            current_session.reset(token)
            registry.release(session)
