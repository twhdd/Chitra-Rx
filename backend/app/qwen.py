"""Client for the fine-tuned Qwen validator served locally by llama.cpp, and the cross-check.

Qwen is a second opinion only. The deterministic shorthand parser stays authoritative: a disagreement adds a
needs_review path, and nothing here ever changes a dose, clears a flag or approves a plan.

Server: llama-server's OpenAI-compatible POST /v1/chat/completions (see docs/LOCAL_QWEN.md).
Settings, all read at call time:
  LOCAL_QWEN_ENABLED    "1" switches the cross-check on (off when unset)
  LOCAL_QWEN_BASE_URL   default http://127.0.0.1:8080/v1
  LOCAL_QWEN_MODEL      model name sent in the request (default local-qwen)
  LOCAL_QWEN_TIMEOUT    seconds per request (default 15; the browser gives up on /extract after 60)
  LOCAL_QWEN_COOLDOWN   seconds to skip a server that just failed (default 30)
"""
import json
import logging
import os
import re
import threading
import time
from dataclasses import dataclass, field
from typing import Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

logger = logging.getLogger(__name__)

# The system prompt the model was fine-tuned with (dataset/train.jsonl). Keep it identical.
INSTRUCTIONS = (
    "You are Chitra Rx's prescription safety validator. Compare raw_ocr_line, gemini_extraction, and "
    "shorthand_draft. Output valid MedicinePlan JSON only. Never guess unclear doses—set unclear fields to "
    "null and needs_review to true."
)
DEFAULT_BASE_URL = "http://127.0.0.1:8080/v1"
MEAL = {"before": "before_food", "after": "after_food", "any": "anytime"}
SLOTS = ("morning", "noon", "night")

_transport: httpx.BaseTransport | None = None  # tests inject a mock here
_lock = threading.Lock()
_clients: dict[tuple, httpx.Client] = {}
_down_until = 0.0
_one_at_a_time = threading.Lock()  # one GPU: a second request waits here, not inside its own timeout


class QwenError(Exception):
    """Base class. The message never contains prescription text."""


class QwenUnavailable(QwenError):
    """Disabled, unreachable, timed out or answered with an HTTP error."""


class QwenBadResponse(QwenError):
    """The server answered, but without a complete, non-empty assistant message."""


def _number(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


def enabled() -> bool:
    return os.environ.get("LOCAL_QWEN_ENABLED", "").strip().lower() in {"1", "true", "yes", "on"}


def reset() -> None:
    """Forget cached clients and the failure cooldown (tests)."""
    global _down_until
    with _lock:
        for client in _clients.values():
            client.close()
        _clients.clear()
        _down_until = 0.0


def _client(url: str, timeout: float) -> httpx.Client:
    key = (url, timeout, _transport)
    with _lock:
        if key not in _clients:
            # trust_env=False: a system proxy must never see a request meant for this machine
            _clients[key] = httpx.Client(base_url=url, timeout=timeout, transport=_transport, trust_env=False)
        return _clients[key]


def _unavailable(reason: str) -> QwenUnavailable:
    global _down_until
    _down_until = time.monotonic() + _number("LOCAL_QWEN_COOLDOWN", 30)
    logger.warning("Qwen cross-check unavailable: %s", reason)
    return QwenUnavailable(reason)


def _bad_response(reason: str) -> QwenBadResponse:
    logger.warning("Qwen cross-check got a bad response: %s", reason)
    return QwenBadResponse(reason)


def generate(instructions: str, input_text: str, max_new_tokens: int = 300) -> str:
    """One chat completion, no retries. Raises QwenUnavailable or QwenBadResponse, never anything else."""
    if not enabled():
        raise QwenUnavailable("disabled")
    url = os.environ.get("LOCAL_QWEN_BASE_URL", "").strip().rstrip("/") or DEFAULT_BASE_URL
    body = {"model": os.environ.get("LOCAL_QWEN_MODEL", "").strip() or "local-qwen",
            "messages": [{"role": "system", "content": instructions}, {"role": "user", "content": input_text}],
            "max_tokens": max_new_tokens, "temperature": 0,
            "chat_template_kwargs": {"enable_thinking": False}}  # trained on answers without reasoning
    with _one_at_a_time:
        if time.monotonic() < _down_until:
            raise QwenUnavailable("recently failed; skipping until the cooldown ends")
        try:
            response = _client(url, _number("LOCAL_QWEN_TIMEOUT", 15)).post("/chat/completions", json=body)
        except (httpx.HTTPError, httpx.InvalidURL) as error:  # refused, timeout, bad base URL
            raise _unavailable(type(error).__name__) from error
    if response.status_code != 200:
        raise _unavailable(f"HTTP {response.status_code}")
    try:
        choice = response.json()["choices"][0]
        content, finish = choice["message"]["content"], choice.get("finish_reason")
    except (ValueError, KeyError, IndexError, TypeError, AttributeError) as error:
        raise _bad_response("not a chat completion") from error
    if finish == "length":
        raise _bad_response("answer was cut off")
    if not isinstance(content, str) or not content.strip():
        raise _bad_response("empty answer")
    return content


# ---- the cross-check ----

class QwenPlan(BaseModel):
    """The model's MedicinePlan answer. Strict: nothing is coerced and unexpected fields are rejected."""
    model_config = ConfigDict(extra="forbid", strict=True)
    drug_name: str | None = None
    form: str | None = None  # null when the prescription does not say tablet/capsule
    morning: float | None = Field(default=None, ge=0, le=4)
    noon: float | None = Field(default=None, ge=0, le=4)
    night: float | None = Field(default=None, ge=0, le=4)
    meal: Literal["before_food", "after_food", "anytime"] | None = None
    days: int | None = Field(default=None, ge=1)
    needs_review: bool
    review_reason: str = ""


@dataclass(frozen=True)
class CrossCheck:
    outcome: Literal["agree", "disagree", "invalid", "unavailable", "skipped"]
    fields: set = field(default_factory=set)  # contract field names to add to needs_review


def _parse(text: str) -> QwenPlan:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    return QwenPlan.model_validate(json.loads(cleaned))


def _deterministic_plan(drug: dict) -> dict:
    slots = drug["slots"]
    return {"drug_name": drug.get("name") or "", "form": drug.get("form") or "",
            "morning": float(slots["morning"]), "noon": float(slots["noon"]), "night": float(slots["night"]),
            "meal": MEAL.get(drug.get("food")), "days": drug.get("days"),
            "needs_review": False, "review_reason": ""}


def _differs(read: str | None, answered: str | None) -> bool:
    """Only two stated values can disagree: the model echoes null for what was never read."""
    return bool(read and answered) and " ".join(read.split()).casefold() != " ".join(answered.split()).casefold()


def _disagreements(drug: dict, plan: QwenPlan) -> set:
    fields = set()
    if _differs(drug.get("name"), plan.drug_name):
        fields.add("name")
    if _differs(drug.get("form"), plan.form):
        fields.add("form")
    # plan.needs_review is the model's free-form opinion (often clinical commentary); only differing values count
    if any(getattr(plan, s) is None or abs(getattr(plan, s) - drug["slots"][s]) > 1e-9 for s in SLOTS):
        fields.add("slots")
    if MEAL.get(drug.get("food")) is not None and plan.meal != MEAL[drug["food"]]:
        fields.add("food")
    if drug.get("days") is not None and plan.days != drug["days"]:
        fields.add("days")
    return fields


def cross_check(drug: dict) -> CrossCheck:
    """Ask Qwen to validate the deterministic reading of one medicine. Only dosing text is sent.

    Skipped when there is nothing to compare (no schedule, as-needed, QID or STAT): those are already
    flagged for the pharmacist. The answer can only add review fields.
    """
    slots, sig = drug.get("slots"), drug.get("sig_text")
    if (not slots or not sig or drug.get("as_needed") or set(drug.get("flags") or []) & {"qid", "stat"}
            or not enabled()):
        return CrossCheck("skipped")
    draft = _deterministic_plan(drug)
    payload = {
        "raw_ocr_line": " ".join(filter(None, [drug.get("name"), drug.get("strength"), sig])),
        "gemini_extraction": {"drug_name": drug.get("name"), "form": drug.get("form"), "frequency_code": sig,
                              "food_code": None, "days": drug.get("days")},
        "shorthand_draft": draft,
    }
    try:
        text = generate(INSTRUCTIONS, json.dumps(payload, ensure_ascii=False), max_new_tokens=300)
    except QwenUnavailable:
        return CrossCheck("unavailable")
    except QwenBadResponse:
        return CrossCheck("invalid", {"slots"})
    try:
        plan = _parse(text)
    except (ValueError, ValidationError) as error:
        kinds = sorted({(".".join(map(str, e["loc"])) or "root") + ":" + e["type"] for e in error.errors()}) if isinstance(error, ValidationError) else ["not_json"]
        logger.warning("Qwen returned an invalid plan (%s); flagging the medicine for review", ", ".join(kinds))
        return CrossCheck("invalid", {"slots"})
    fields = _disagreements(drug, plan)
    if fields:
        logger.info("Qwen disagrees with the deterministic reading on: %s", ", ".join(sorted(fields)))
    return CrossCheck("disagree" if fields else "agree", fields)
