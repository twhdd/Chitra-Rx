from typing import Literal, Optional
from pydantic import BaseModel


class MedicinePlan(BaseModel):
    drug_name: str
    form: Literal["tablet", "capsule", "syrup", "drops", "cream", "inhaler", "other"]
    morning: Optional[float] = None
    noon: Optional[float] = None
    night: Optional[float] = None
    meal: Optional[Literal["before_food", "after_food", "anytime"]] = None
    days: Optional[int] = None
    needs_review: bool = False
    review_reason: str = ""


TIMING_MAP: dict[str, tuple[float, float, float]] = {
    "1-0-0": (1.0, 0.0, 0.0),
    "0-1-0": (0.0, 1.0, 0.0),
    "0-0-1": (0.0, 0.0, 1.0),
    "1-0-1": (1.0, 0.0, 1.0),
    "1-1-0": (1.0, 1.0, 0.0),
    "0-1-1": (0.0, 1.0, 1.0),
    "1-1-1": (1.0, 1.0, 1.0),
    "1-0-1/2": (1.0, 0.0, 0.5),
    "OD": (1.0, 0.0, 0.0),
    "BD": (1.0, 0.0, 1.0),
    "TDS": (1.0, 1.0, 1.0),
    "TID": (1.0, 1.0, 1.0),
    "HS": (0.0, 0.0, 1.0),
}

MEAL_MAP: dict[str, Literal["before_food", "after_food", "anytime"]] = {
    "AC": "before_food",
    "BF": "before_food",
    "PC": "after_food",
    "AF": "after_food",
}


def draft_from_shorthand(
    drug_name: str,
    form: str,
    freq_code: Optional[str],
    food_code: Optional[str],
    days: Optional[int],
) -> MedicinePlan:
    clean_freq = freq_code.strip().upper() if freq_code else ""
    clean_food = food_code.strip().upper() if food_code else ""

    timing = TIMING_MAP.get(clean_freq)
    meal = MEAL_MAP.get(clean_food)
    valid_form = form if form in {"tablet", "capsule", "syrup", "drops", "cream", "inhaler"} else "other"

    if timing is None:
        return MedicinePlan(
            drug_name=drug_name,
            form=valid_form,
            meal=meal,
            days=days,
            needs_review=True,
            review_reason=f"Unrecognized or missing frequency: '{freq_code}'",
        )

    return MedicinePlan(
        drug_name=drug_name,
        form=valid_form,
        morning=timing[0],
        noon=timing[1],
        night=timing[2],
        meal=meal,
        days=days,
        needs_review=(days is None),
        review_reason="" if days is not None else "Missing duration (days)",
    )
