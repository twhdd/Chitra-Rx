import os
from typing import Type

from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from .models import Drug


class GeminiSlots(BaseModel):
    morning: float | None
    noon: float | None
    night: float | None


class GeminiConfidence(BaseModel):
    name: float | None
    slots: float | None
    food: float | None
    days: float | None


class GeminiDrug(BaseModel):
    name: str | None
    strength: str | None
    form: str | None
    sig_text: str | None
    slots: GeminiSlots
    food: str | None
    days: int | None
    as_needed: bool
    flags: list[str]
    notes: str
    confidence: GeminiConfidence


class GeminiResult(BaseModel):
    drugs: list[GeminiDrug]


PROMPT = """
Read this prescription and return only the medicines and fields that are
legible. Read only what is written: do not guess, infer, or complete anything
unreadable. Put the dosing instruction copied exactly in sig_text, without the
drug name or strength. Use null for anything you cannot read. Provide a
confidence from 0 to 1 for name, slots, food, and days. The three schedule
slots are morning, noon, and night. Do not convert an unclear instruction into
a schedule.
"""

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


class ExtractionError(Exception):
    pass


def _client_result(
    image_bytes: bytes, mime_type: str, result_model: Type[BaseModel]
) -> BaseModel:
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    response = client.models.generate_content(
        model=os.environ["GEMINI_MODEL"],
        contents=[
            types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            PROMPT,
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=result_model,
        ),
    )
    if response.parsed is not None:
        return result_model.model_validate(response.parsed)
    if response.text:
        return result_model.model_validate_json(response.text)
    raise ValueError("Gemini response did not contain JSON.")


def _to_drug(result: GeminiDrug) -> Drug:
    confidence = {
        field: getattr(result.confidence, field) or 0.0
        for field in ("name", "slots", "food", "days")
    }
    return Drug.model_validate(
        {
            "name": result.name,
            "strength": result.strength,
            "form": result.form,
            "sig_text": result.sig_text,
            "slots": {
                field: getattr(result.slots, field) or 0.0
                for field in ("morning", "noon", "night")
            },
            "food": result.food or "any",
            "days": result.days,
            "as_needed": result.as_needed,
            "flags": result.flags,
            "notes": result.notes,
            "confidence": confidence,
        }
    )


def extract(image_bytes: bytes, mime_type: str = "image/jpeg") -> list[Drug]:
    if not os.environ.get("GEMINI_API_KEY") or not os.environ.get("GEMINI_MODEL"):
        raise ExtractionError("Gemini is not configured. Set GEMINI_API_KEY and GEMINI_MODEL.")
    if mime_type not in ALLOWED_IMAGE_TYPES:
        raise ExtractionError("Upload a JPEG, PNG, or WebP image.")

    last_issue = "response did not match the extraction schema"
    for attempt in range(2):
        try:
            result = _client_result(image_bytes, mime_type, GeminiResult)
            return [_to_drug(drug) for drug in result.drugs]
        except (ValidationError, ValueError) as error:
            if isinstance(error, ValidationError):
                last_issue = ", ".join(
                    ".".join(str(part) for part in item["loc"])
                    or item["type"]
                    for item in error.errors(include_input=False)
                )
            else:
                last_issue = str(error)
            if attempt == 1:
                raise ExtractionError(
                    "Gemini returned data that did not match the expected fields "
                    f"after one retry ({last_issue})."
                ) from error
        except errors.APIError as error:
            raise ExtractionError(f"Gemini could not read the image: {error.message}") from error

    raise ExtractionError("Gemini could not read the image.")
