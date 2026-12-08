"""Opt-in provider experiment, isolated from normal AI services and caches."""
import asyncio
import hashlib
import json
import time
import urllib.error
import urllib.request
from collections import OrderedDict

from pydantic import BaseModel, Field

from ..config import (
    CATCHUP_GEMINI_MODEL, GEMINI_API_KEY, GROQ_API_KEY,
    COMPARISON_GROQ_MODEL, COMPARISON_TIMEOUT_SECONDS,
)
from ..catchup.ai import CatchUpAIService, SYSTEM_PROMPT, prompt_payload, validate_narrative
from ..catchup.context import build_context


class ComparisonRequest(BaseModel):
    match_id: str
    stream_id: str
    generation: int = Field(ge=0)
    from_index: int = Field(ge=0)
    to_index: int = Field(ge=0)


class ComparisonBusy(Exception):
    pass


def comparison_status():
    return {"default_provider": "gemini", "providers": [
        {"provider": "gemini", "model": CATCHUP_GEMINI_MODEL, "configured": bool(GEMINI_API_KEY)},
        {"provider": "groq", "model": COMPARISON_GROQ_MODEL, "configured": bool(GROQ_API_KEY)},
    ]}


def build_prompt(context):
    # Exact same prompt and temperature as the production catch-up path.
    return (f"{SYSTEM_PROMPT}\n\nMATCH CONTEXT (JSON):\n"
            f"{json.dumps(prompt_payload(context), indent=2)}\n\nReturn the JSON object only.")


def _gemini(prompt):
    # A separate instance: never mutate the existing service or its cache.
    service = CatchUpAIService()
    return service._request(service._ensure_client(), prompt)


def _groq(prompt):
    payload = {"model": COMPARISON_GROQ_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.35, "max_completion_tokens": 2048,
        "response_format": {"type": "json_object"}}
    if COMPARISON_GROQ_MODEL.startswith("openai/gpt-oss"):
        payload["reasoning_effort"] = "low"
    request = urllib.request.Request("https://api.groq.com/openai/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"), method="POST",
        headers={"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json",
                 "User-Agent": "MatchLens/1.0"})
    with urllib.request.urlopen(request, timeout=25) as response:
        result = json.load(response)
    return result["choices"][0]["message"]["content"] or ""


def _safe_error(exc):
    # Never return/log provider response bodies, URLs or credentials.
    code = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    if code == 401 or code == 403:
        return "Provider rejected authentication or model access. Check the server configuration."
    if code == 429:
        return "Provider rate limit or quota reached. Try again later."
    if code == 404:
        return "Configured model is unavailable. Check the server model setting."
    return "Provider request failed. The normal Gemini workflow is unaffected."


class AIComparisonService:
    def __init__(self):
        self.cache = OrderedDict()
        self.inflight = {}

    async def _run_provider(self, provider, context, prompt):
        status = next(p for p in comparison_status()["providers"] if p["provider"] == provider)
        result = {**status, "status": "unconfigured", "latency_ms": 0,
                  "narrative": None, "issues": [], "error": ""}
        if not status["configured"]:
            result["error"] = "API key is not configured on the server."
            return result
        started = time.perf_counter()
        try:
            raw = await asyncio.wait_for(asyncio.to_thread(_gemini if provider == "gemini" else _groq, prompt),
                                         timeout=COMPARISON_TIMEOUT_SECONDS)
            try:
                narrative = CatchUpAIService._parse(raw)
            except (ValueError, TypeError):
                result.update(status="invalid_response", error="Response was not valid recap JSON; no answer was accepted.")
            else:
                validation = validate_narrative(narrative, context)
                result.update(status="accepted" if validation.passed else "rejected",
                    narrative=narrative.model_dump() if validation.passed else None,
                    issues=validation.issues[:8])
        except (asyncio.TimeoutError, TimeoutError):
            result.update(status="timeout", error="Provider exceeded the comparison time limit.")
        except Exception as exc:
            result.update(status="error", error=_safe_error(exc))
        result["latency_ms"] = round((time.perf_counter() - started) * 1000)
        return result

    async def compare(self, feed, request):
        key = (feed.match_id, feed.stream_id, feed.generation, request.from_index, request.to_index,
               CATCHUP_GEMINI_MODEL, COMPARISON_GROQ_MODEL)
        if key in self.cache:
            return {**self.cache[key], "cached": True}
        if key in self.inflight:
            return await asyncio.shield(self.inflight[key])
        if self.inflight:
            raise ComparisonBusy()
        # Freeze context synchronously before awaiting either external provider.
        context = build_context(feed.match_info, feed.deliveries,
            from_index=request.from_index, to_index=request.to_index,
            mode="get_me_up_to_speed" if request.from_index == 0 else "since_last_checked",
            current_state=feed.get_current_state() if request.to_index == feed.current_index else None)
        prompt = build_prompt(context)

        async def generate():
            try:
                results = await asyncio.gather(*(self._run_provider(p, context, prompt) for p in ("gemini", "groq")))
                response = {"match_id": request.match_id, "stream_id": request.stream_id,
                    "generation": request.generation, "from_index": request.from_index,
                    "to_index": request.to_index, "cached": False,
                    "prompt_sha256": hashlib.sha256(prompt.encode()).hexdigest(),
                    "window": context.window.model_dump(), "state_now": context.state_now.model_dump(),
                    "evidence": [{"event_id": e.event_id, "fact": e.narrative_hint,
                                  "position": e.position_label} for e in context.events[:5]],
                    "results": results}
                # Failures remain retryable; accepted and guardrail-rejected runs can be inspected without more calls.
                if all(r["status"] in ("accepted", "rejected") for r in results):
                    self.cache[key] = response
                    while len(self.cache) > 16:
                        self.cache.popitem(last=False)
                return response
            finally:
                self.inflight.pop(key, None)

        self.inflight[key] = asyncio.create_task(generate())
        return await asyncio.shield(self.inflight[key])
