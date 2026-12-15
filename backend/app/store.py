import json
import os
from pathlib import Path
from uuid import UUID

from .models import Plan


DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def save(plan: Plan) -> Plan:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    destination = DATA_DIR / f"{plan.plan_id}.json"
    temporary = destination.with_suffix(".json.tmp")
    temporary.write_text(
        json.dumps(plan.model_dump(mode="json"), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    os.replace(temporary, destination)
    return plan


def get(plan_id: str) -> Plan | None:
    try:
        safe_plan_id = str(UUID(plan_id))
    except ValueError:
        return None
    path = DATA_DIR / f"{safe_plan_id}.json"
    if not path.is_file():
        return None
    return Plan.model_validate_json(path.read_text(encoding="utf-8"))
