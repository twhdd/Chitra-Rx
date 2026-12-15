from enum import Enum

from pydantic import BaseModel, ConfigDict, Field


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


class Slots(BaseModel):
    model_config = ConfigDict(extra="forbid")

    morning: float = Field(ge=0, le=4)
    noon: float = Field(ge=0, le=4)
    night: float = Field(ge=0, le=4)


class Confidence(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: float = Field(default=0, ge=0, le=1)
    slots: float = Field(default=0, ge=0, le=1)
    food: float = Field(default=0, ge=0, le=1)
    days: float = Field(default=0, ge=0, le=1)


class Drug(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = None
    strength: str | None = None
    form: Form | None = None
    sig_text: str | None = None
    slots: Slots
    food: Food
    days: int | None = Field(default=None, ge=1)
    as_needed: bool = False
    flags: list[str] = Field(default_factory=list)
    notes: str = ""
    confidence: Confidence = Field(default_factory=Confidence)


class Extraction(BaseModel):
    model_config = ConfigDict(extra="forbid")

    drugs: list[Drug]
    needs_review: list[str]


class PlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language: str = Field(pattern="^(ta|hi|en)$")
    drugs: list[Drug] = Field(min_length=1, max_length=5)


class Audio(BaseModel):
    model_config = ConfigDict(extra="forbid")

    morning: str | None = None
    noon: str | None = None
    night: str | None = None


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


class PlannedDrug(Drug):
    marker_colour: MarkerColour
    marker_shape: MarkerShape
    audio: Audio


class Plan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    plan_id: str
    language: str
    drugs: list[PlannedDrug]
