"""Extractions live in memory only; confirmed plans are JSON files (contract section 1)."""
import json
import os
import threading
from collections import OrderedDict
from dataclasses import dataclass
from pathlib import Path
from uuid import UUID, uuid4

from .models import PlanResponse

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
MAX_EXTRACTIONS = 500


@dataclass(frozen=True)
class StoredExtraction:
    source: str
    drugs: list[dict]
    needs_review: list[str]


EXTRACTIONS: "OrderedDict[str, StoredExtraction]" = OrderedDict()
_lock = threading.Lock()


def put_extraction(source: str, drugs: list[dict], needs_review: list[str], extraction_id: str | None = None) -> str:
    extraction_id = extraction_id or str(uuid4())
    with _lock:
        EXTRACTIONS[extraction_id] = StoredExtraction(source, drugs, needs_review)
        while len(EXTRACTIONS) > MAX_EXTRACTIONS:
            EXTRACTIONS.popitem(last=False)
    return extraction_id


def get_extraction(extraction_id: str) -> StoredExtraction | None:
    with _lock:
        return EXTRACTIONS.get(extraction_id)


def save(plan: PlanResponse) -> PlanResponse:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    destination = DATA_DIR / f"{plan.plan_id}.json"
    temporary = destination.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(plan.public(), ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(temporary, destination)
    return plan


def get(plan_id: str) -> PlanResponse | None:
    """None for an unknown or malformed id. Raises OSError, ValueError or ValidationError for a damaged file."""
    try:
        safe_id = str(UUID(plan_id))
    except ValueError:
        return None
    path = DATA_DIR / f"{safe_id}.json"
    if not path.is_file():
        return None
    return PlanResponse.model_validate_json(path.read_text(encoding="utf-8"))
