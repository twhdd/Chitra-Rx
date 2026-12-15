"""Client for the fine-tuned Qwen validator hosted on a Kaggle notebook (POST /generate), and the cross-check.

Qwen is a second opinion only. The deterministic shorthand parser stays authoritative: a disagreement adds a
needs_review path, and nothing here ever changes a dose, clears a flag or approves a plan.

Server contract (checked against the live endpoint): POST /generate with
{"instructions", "input", "max_new_tokens"} returns {"output_text"}. No authentication and no health route exist.
Settings, all read at call time so a new tunnel URL needs only an environment change:
  KAGGLE_QWEN_URL          base URL of the tunnel (required to enable)
  KAGGLE_QWEN_ENABLED      "false" switches it off even when the URL is set
  KAGGLE_QWEN_TIMEOUT      seconds per request (default 60)
  KAGGLE_QWEN_MAX_RETRIES  extra tries after a transient failure (default 1)
  KAGGLE_QWEN_COOLDOWN     seconds to skip a service that just failed (default 30)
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
TRANSIENT_STATUS = {502, 503, 504}
MEAL = {"before": "before_food", "after": "after_food", "any": "anytime"}
SLOTS = ("morning", "noon", "night")

_transport: httpx.BaseTransport | None = None  # tests inject a mock here
_lock = threading.Lock()
_clients: dict[tuple, httpx.Client] = {}
_down_until = 0.0
_last_result: str | None = None
_sleep = time.sleep


class QwenError(Exception):
    """Base class. The message never contains prescription text."""


class QwenUnavailable(QwenError):
    """Disabled, unreachable, timed out or answered with an HTTP error."""


class QwenBadResponse(QwenError):
    """The server answered, but not with the documented {"output_text": "<non-empty string>"}."""


def _number(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


def enabled() -> bool:
    url = os.environ.get("KAGGLE_QWEN_URL", "").strip()
    return bool(url) and os.environ.get("KAGGLE_QWEN_ENABLED", "true").strip().lower() not in {"0", "false", "no", "off"}


def reset() -> None:
    """Forget cached clients and the failure cooldown (tests, and after changing the URL by hand)."""
    global _down_until, _last_result
    with _lock:
        for client in _clients.values():
            client.close()
        _clients.clear()
        _down_until = 0.0
        _last_result = None


def status() -> dict:
    """Safe to show: no URL, no secrets, no error text. last_result is what was actually observed."""
    return {"enabled": enabled(), "configured": bool(os.environ.get("KAGGLE_QWEN_URL", "").strip()),
            "last_result": _last_result}


def _client(url: str, timeout: float) -> httpx.Client:
    key = (url, timeout, _transport)
    with _lock:
        if key not in _clients:
            _clients[key] = httpx.Client(base_url=url, timeout=timeout, transport=_transport)
        return _clients[key]


def _fail(reason: str, error_class: type[QwenError] = QwenUnavailable) -> QwenError:
    global _down_until, _last_result
    _last_result = "failed"
    _down_until = time.monotonic() + _number("KAGGLE_QWEN_COOLDOWN", 30)
    logger.warning("Qwen cross-check unavailable: %s", reason)
    return error_class(reason)


def generate(instructions: str, input_text: str, max_new_tokens: int = 300) -> str:
    """One call to the Kaggle server. Raises QwenUnavailable or QwenBadResponse, never anything else."""
    global _last_result
    if not enabled():
        raise QwenUnavailable("disabled or not configured")
    if time.monotonic() < _down_until:
        raise QwenUnavailable("recently failed; skipping until the cooldown ends")
    url = os.environ["KAGGLE_QWEN_URL"].strip().rstrip("/")
    client = _client(url, _number("KAGGLE_QWEN_TIMEOUT", 60))
    body = {"instructions": instructions, "input": input_text, "max_new_tokens": max_new_tokens}
    attempts = 1 + max(0, int(_number("KAGGLE_QWEN_MAX_RETRIES", 1)))
    for attempt in range(1, attempts + 1):
        try:
            response = client.post("/generate", json=body)
        except httpx.TransportError as error:  # connection refused, timeout, DNS, TLS
            if attempt < attempts:
                _sleep(0.5 * attempt)
                continue
            raise _fail(f"{type(error).__name__}") from error
        if response.status_code in TRANSIENT_STATUS and attempt < attempts:
            _sleep(0.5 * attempt)
            continue
        if response.status_code != 200:
            raise _fail(f"HTTP {response.status_code}")
        try:
            output = response.json()["output_text"]
        except (ValueError, KeyError, TypeError) as error:
            raise _fail("response was not the documented JSON", QwenBadResponse) from error
        if not isinstance(output, str) or not output.strip():
            raise _fail("output_text was missing or empty", QwenBadResponse)
        _last_result = "ok"
        return output
    raise _fail("no attempt completed")  # unreachable; keeps the type checker honest


# ---- the cross-check ----

class QwenPlan(BaseModel):
    """The model's MedicinePlan answer. Strict: nothing is coerced and unexpected fields are rejected."""
    model_config = ConfigDict(extra="forbid", strict=True)
    drug_name: str | None = None  # echoed back, never compared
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


def _disagreements(drug: dict, plan: QwenPlan) -> set:
    fields = set()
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
