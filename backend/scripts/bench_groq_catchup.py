"""Benchmark Groq's hosted models on the catch-up prompt at three context sizes.

Everything deterministic is reused: the real ``ReplayMatchFeed``, the real
``build_context`` output, and the real ``validate_narrative`` guardrail. Only the
model call changes, so the numbers are comparable with the Gemini path.

Usage (from ``backend/``, after ``pip install groq``):
    python scripts/bench_groq_catchup.py
    python scripts/bench_groq_catchup.py --index 202 --models openai/gpt-oss-120b
    python scripts/bench_groq_catchup.py --from-index 186 --index 210 \
        --mode since_last_checked --variants compact --repeat 3
"""

import argparse
import copy
import json
import os
import sys
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(Path(__file__).resolve().parent.parent.parent / ".env")

from groq import Groq  # noqa: E402

from app.catchup.ai import (  # noqa: E402
    FENCE_RE,
    SYSTEM_PROMPT,
    prompt_payload,
    validate_narrative,
)
from app.catchup.context import build_context  # noqa: E402
from app.catchup.models import CatchUpNarrative  # noqa: E402
from app.config import DEFAULT_MATCH_ID  # noqa: E402
from app.engine.replay_feed import ReplayMatchFeed  # noqa: E402

MODEL_DEFAULT = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]
MAX_TOKENS = 1200


def _events_compact(payload: dict, count: int) -> List[dict]:
    """Only the fields the narrative is actually allowed to use."""
    out = []
    for event in payload["events"][:count]:
        out.append(
            {
                "event_id": event["event_id"],
                "label": event["label"],
                "before": event["before"],
                "after": event["after"],
                "fact": event["fact"],
            }
        )
    return out


def compact_payload(context, count: int = 5) -> dict:
    """Keeps the story essentials, drops per-phase and per-innings tables."""
    payload = prompt_payload(context)
    return {
        "match": payload["match"],
        "mode": payload["mode"],
        "window": payload["window"],
        "state_before": payload["state_before"],
        "state_now": payload["state_now"],
        "current_notes": payload["current_notes"],
        "events": _events_compact(payload, count),
    }


def minimal_payload(context, count: int = 4) -> dict:
    """Situation plus the ranked moments; no supporting tables at all."""
    payload = compact_payload(context, count)
    payload["events"] = [
        {"event_id": event["event_id"], "fact": event["fact"]}
        for event in payload["events"]
    ]
    return payload


VARIANT_BUILDERS = {
    "full": lambda ctx: prompt_payload(ctx),
    "compact": lambda ctx: compact_payload(ctx),
    "minimal": lambda ctx: minimal_payload(ctx),
}


def run_one(
    client: Groq,
    model: str,
    payload: dict,
    context,
) -> Tuple[str, Optional[CatchUpNarrative], dict]:
    prompt = (
        f"{SYSTEM_PROMPT}\n\n"
        f"MATCH CONTEXT (JSON):\n{json.dumps(payload, indent=2)}\n\n"
        "Return the JSON object only."
    )
    kwargs = {}
    if model.startswith("openai/gpt-oss"):
        # Keeps the reasoning tokens (and the bill) small on the gpt-oss models.
        kwargs["reasoning_effort"] = "low"

    started = time.perf_counter()
    try:
        response = client.chat.completions.create(
            model=model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.35,
            max_completion_tokens=MAX_TOKENS,
            response_format={"type": "json_object"},
            **kwargs,
        )
        elapsed = time.perf_counter() - started
        raw = response.choices[0].message.content or ""
        usage = {
            "prompt": getattr(response.usage, "prompt_tokens", None),
            "completion": getattr(response.usage, "completion_tokens", None),
        }
        try:
            narrative = CatchUpNarrative(**json.loads(FENCE_RE.sub("", raw.strip())))
        except Exception as exc:  # invalid JSON or wrong shape
            return "FAILED", None, {
                "seconds": round(elapsed, 2),
                "error": f"{type(exc).__name__}: {exc}"[:180],
                **usage,
            }
        validation = validate_narrative(narrative, context)
        return "PASSED" if validation.passed else "REJECTED", narrative, {
            "seconds": round(elapsed, 2),
            "issues": validation.issues,
            **usage,
        }
    except Exception as exc:
        return "ERROR", None, {
            "seconds": round(time.perf_counter() - started, 2),
            "error": f"{type(exc).__name__}: {exc}"[:180],
        }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--match-id", default=DEFAULT_MATCH_ID)
    parser.add_argument("--index", type=int, default=None)
    parser.add_argument("--from-index", type=int, default=0)
    parser.add_argument("--mode", default="get_me_up_to_speed")
    parser.add_argument("--models", nargs="*", default=MODEL_DEFAULT)
    parser.add_argument("--variants", nargs="*", default=list(VARIANT_BUILDERS))
    parser.add_argument("--repeat", type=int, default=1)
    parser.add_argument("--show", action="store_true", help="print each narrative")
    args = parser.parse_args()

    api_key = os.environ.get("GROQ_API_KEY", "")
    if not api_key:
        print("GROQ_API_KEY is not set; nothing to test.")
        return 2
    client = Groq(api_key=api_key)

    feed = ReplayMatchFeed(match_id=args.match_id)
    index = args.index if args.index is not None else feed.current_index
    if index and index != feed.current_index:
        feed.jump_to_delivery(index)

    context = build_context(
        feed.match_info,
        feed.deliveries,
        from_index=args.from_index,
        to_index=feed.current_index,
        mode=args.mode,
        current_state=feed.get_current_state(),
    )

    print(
        f"match {context.match_id} | {context.team1} vs {context.team2} | "
        f"window {context.window.from_label} -> {context.window.to_label} | "
        f"{len(context.events)} events | mode {context.mode}"
    )

    payloads: Dict[str, dict] = {}
    for name in args.variants:
        payloads[name] = VARIANT_BUILDERS[name](context)
        size = len(json.dumps(payloads[name]))
        print(f"  {name:8s} payload {size:6d} chars (~{size // 4} tokens)")

    results = []
    for model in args.models:
        for name, payload in payloads.items():
            for attempt in range(args.repeat):
                status, narrative, meta = run_one(client, model, copy.deepcopy(payload), context)
                results.append((model, name, status, narrative, meta))
                line = (
                    f"{model:24s} {name:8s} {status:8s} {meta.get('seconds', 0):6.2f}s "
                    f"prompt={meta.get('prompt')} out={meta.get('completion')}"
                )
                if meta.get("issues"):
                    line += f" issues={meta['issues'][:3]}"
                if meta.get("error"):
                    line += f" error={meta['error']}"
                print(line)
                if args.show and narrative is not None:
                    print(json.dumps(narrative.model_dump(), indent=2)[:2000])

    summary: Dict[Tuple[str, str], List[str]] = {}
    for model, name, status, _, _ in results:
        summary.setdefault((model, name), []).append(status)
    print("\nSUMMARY (best first by pass rate, then latency)")
    rows = []
    for (model, name), statuses in summary.items():
        passes = statuses.count("PASSED")
        times = [
            meta["seconds"]
            for m, n, _, _, meta in results
            if m == model and n == name
        ]
        rows.append((passes / len(statuses), sum(times) / len(times), model, name))
    for rate, avg, model, name in sorted(rows, key=lambda r: (-r[0], r[1])):
        print(f"  {rate * 100:5.0f}% pass  {avg:6.2f}s avg  {model} / {name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
