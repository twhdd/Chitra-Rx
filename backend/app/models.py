"""Request and response models for Contract v2 (docs/contract/API_CONTRACT.md, schema.json).

Every model is closed: an unknown field is a 422. Nullable fields are always present.
"""
import re
from enum import Enum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Id = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{8,64}$")]
REVIEW_PATH = re.compile(r"^drugs\[\d+\]\.(name|form|slots|food|days)$")


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Form(str, Enum):
    TABLET = "tablet"
    CAPSULE = "capsule"
    SYRUP = "syrup"
    INJECTION = "injection"
    DROPS = "drops"
    OTHER = "other"


class Food(str, Enum):
    BEFORE = "before"
    AFTER = "after"
    ANY = "any"


class Flag(str, Enum):
    QID = "qid"
    SOS = "sos"
    STAT = "stat"


class Language(str, Enum):
    TA = "ta"
    HI = "hi"
    EN = "en"


class MarkerColour(str, Enum):
    BLUE = "blue"
    ORANGE = "orange"
    BLACK = "black"
    YELLOW = "yellow"
    PINK = "pink"


class MarkerShape(str, Enum):
    CIRCLE = "circle"
    SQUARE = "square"
    TRIANGLE = "triangle"
    STAR = "star"
    DIAMOND = "diamond"


SlotValue = Annotated[float, Field(ge=0, le=4)]
Unit = Annotated[float, Field(ge=0, le=1)]
AudioPath = Annotated[str, StringConstraints(pattern=r"^/audio/[A-Za-z0-9._-]+\.mp3$")]


class Slots(Closed):
    morning: SlotValue
    noon: SlotValue
    night: SlotValue

    @field_validator("morning", "noon", "night")
    @classmethod
    def whole_or_half(cls, value: float) -> float:
        if value * 2 != int(value * 2):
            raise ValueError("a slot must be a multiple of 0.5")
        return value

    def values(self) -> tuple[float, float, float]:
        return (self.morning, self.noon, self.night)


class Confidence(Closed):
    name: Unit
    slots: Unit
    food: Unit
    days: Unit


def _unique(flags: list[Flag]) -> list[Flag]:
    if len(set(flags)) != len(flags):
        raise ValueError("flags must not repeat")
    return flags


class ExtractedDrug(Closed):
    """Section 3.1. All eleven keys are always present; null means not read."""

    name: str | None
    strength: str | None
    form: Form | None
    sig_text: str | None
    slots: Slots | None
    food: Food | None
    days: int | None = Field(ge=1)
    as_needed: bool
    flags: list[Flag]
    notes: str
    confidence: Confidence

    @field_validator("flags")
    @classmethod
    def flags_unique(cls, flags: list[Flag]) -> list[Flag]:
        return _unique(flags)

    @model_validator(mode="after")
    def server_guarantees(self) -> "ExtractedDrug":
        flags = set(self.flags)
        if Flag.SOS in flags and not self.as_needed:
            raise ValueError("sos implies as_needed")
        if (Flag.QID in flags or Flag.STAT in flags or self.as_needed) and self.slots is not None:
            raise ValueError("qid, stat and as-needed medicines have no slots")
        if Flag.STAT in flags and self.days is not None:
            raise ValueError("stat has no days")
        return self


class ExtractionBody(Closed):
    drugs: list[ExtractedDrug]
    needs_review: list[str]

    @field_validator("needs_review")
    @classmethod
    def paths(cls, paths: list[str]) -> list[str]:
        if len(set(paths)) != len(paths) or not all(REVIEW_PATH.match(p) for p in paths):
            raise ValueError("needs_review must be unique drugs[i].field paths")
        return paths


class ExtractionResponse(ExtractionBody):
    extraction_id: Id
    status: Literal["unverified"] = "unverified"
    source: Literal["pharmacist_upload", "patient_upload"]


class ReadbackRequest(Closed):
    extraction_id: Id
    language: Language


class ReadbackResponse(Closed):
    status: Literal["unverified"] = "unverified"
    source: Literal["patient_upload"] = "patient_upload"
    language: Language
    audio: AudioPath | None


class ConfirmedDrug(Closed):
    """Section 3.2. The semantic rules are checked in PlanRequest so the message names the medicine."""

    name: Annotated[str, StringConstraints(min_length=1)]
    form: Form
    food: Food
    as_needed: bool
    flags: list[Flag]
    slots: Slots | None
    days: int | None = Field(ge=1)
    strength: str | None = None
    sig_text: str | None = None
    notes: str = ""
    confidence: Confidence | None = None

    @field_validator("flags")
    @classmethod
    def flags_unique(cls, flags: list[Flag]) -> list[Flag]:
        return _unique(flags)


def problem_with(drug: ConfirmedDrug) -> str | None:
    """What is wrong with this confirmed medicine, or None. Section 3.2."""
    if Flag.QID in drug.flags:
        return "uses QID, which is not supported in a picture plan."
    if Flag.STAT in drug.flags:
        return "uses STAT, which is not supported in a picture plan."
    if Flag.SOS in drug.flags and not drug.as_needed:
        return "is marked sos, so it must be as-needed."
    if drug.as_needed:
        return "is as-needed, so its schedule must be empty." if drug.slots is not None else None
    if drug.slots is None:
        return "needs a schedule."
    if not any(drug.slots.values()):
        return "needs at least one scheduled dose."
    if drug.days is None:
        return "needs a course duration before a plan can be made."
    return None


class PlanRequest(Closed):
    extraction_id: Id
    language: Language
    drugs: list[ConfirmedDrug] = Field(min_length=1, max_length=5)

    @model_validator(mode="after")
    def every_medicine_is_plannable(self) -> "PlanRequest":
        for number, drug in enumerate(self.drugs, start=1):
            problem = problem_with(drug)
            if problem:
                raise ValueError(f"Drug {number} {problem}")
        return self


class Audio(Closed):
    morning: AudioPath | None = None
    noon: AudioPath | None = None
    night: AudioPath | None = None
    as_needed: AudioPath | None = None


class PlannedDrug(ConfirmedDrug):
    marker_colour: MarkerColour
    marker_shape: MarkerShape
    audio: Audio

    @model_validator(mode="after")
    def audio_matches_schedule(self) -> "PlannedDrug":
        for slot in ("morning", "noon", "night"):
            dose = getattr(self.slots, slot) if self.slots is not None else 0
            if (self.as_needed or dose == 0) and getattr(self.audio, slot) is not None:
                raise ValueError(f"{slot} audio is not applicable")
        if not self.as_needed and self.audio.as_needed is not None:
            raise ValueError("as_needed audio is not applicable")
        return self


class PlanResponse(Closed):
    plan_id: Id
    status: Literal["verified"] = "verified"
    source: Literal["pharmacist_review"] = "pharmacist_review"
    language: Language
    drugs: list[PlannedDrug] = Field(min_length=1, max_length=5)

    def public(self) -> dict:
        """JSON for the wire. confidence appears only on medicines that had it (section 3.3)."""
        body = self.model_dump(mode="json")
        for drug in body["drugs"]:
            if drug["confidence"] is None:
                del drug["confidence"]
        return body
