import hashlib
import json
import logging
import os
from pathlib import Path
from email import policy
from email.parser import BytesParser
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from . import store
from .extract import ALLOWED_IMAGE_TYPES, ExtractionError, extract
from .markers import marker_for
from .models import Audio, Drug, Extraction, Plan, PlanRequest, PlannedDrug, Slots

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).resolve().parent.parent
FIXTURE_DIR = ROOT_DIR / "fixtures"
AUDIO_DIR = store.DATA_DIR / "audio"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_BYTES = 10 * 1024 * 1024

app = FastAPI(title="Chitra Rx API", version="1.0.0")
app.mount("/audio", StaticFiles(directory=AUDIO_DIR), name="audio")


def _demo_extract(image_bytes: bytes) -> list[Drug]:
    registry_path = FIXTURE_DIR / "demo_responses.json"
    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    digest = hashlib.sha256(image_bytes).hexdigest()
    response = registry.get(digest)
    if response is None:
        raise HTTPException(
            status_code=404,
            detail="This image is not registered for demo mode. Add its SHA-256 to demo_responses.json.",
        )
    try:
        extraction = Extraction.model_validate(response)
    except ValidationError as error:
        raise HTTPException(
            status_code=500, detail="The saved demo response is invalid."
        ) from error
    return extraction.drugs


async def _read_image_upload(request: Request) -> tuple[bytes, str]:
    content_type = request.headers.get("content-type", "")
    if not content_type.lower().startswith("multipart/form-data;"):
        raise HTTPException(status_code=415, detail="Upload the image as multipart form data.")

    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image uploads must be 10 MiB or smaller.")

    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="Image uploads must be 10 MiB or smaller.")

    headers = (
        f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n"
    ).encode("latin-1")
    message = BytesParser(policy=policy.default).parsebytes(headers + body)
    if not message.is_multipart():
        raise HTTPException(status_code=400, detail="The multipart image upload is invalid.")

    images = [
        part
        for part in message.iter_parts()
        if part.get_content_disposition() == "form-data"
        and part.get_param("name", header="content-disposition") == "image"
    ]
    if len(images) != 1:
        raise HTTPException(status_code=400, detail="Send exactly one image in the image field.")

    image = images[0]
    mime_type = image.get_content_type()
    if mime_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, or WebP image.")
    image_bytes = image.get_payload(decode=True) or b""
    if not image_bytes:
        raise HTTPException(status_code=400, detail="The uploaded image is empty.")
    return image_bytes, mime_type


def _normalise(drug: Drug) -> tuple[dict, list[str]]:
    try:
        from .shorthand import normalise
    except ModuleNotFoundError as error:
        if error.name != f"{__package__}.shorthand":
            raise
        return drug.model_dump(mode="json"), []
    return normalise(drug.model_dump(mode="json"))


def _model_prediction(sig_text: str | None) -> dict | None:
    if not sig_text:
        return None
    try:
        from model.predict import model_predict
    except ModuleNotFoundError as error:
        if error.name not in {"model", "model.predict"}:
            raise
        return None
    return model_predict(sig_text)


def _voice_clips(drug: Drug, language: str) -> Audio:
    try:
        from .voice import make_clips
    except ModuleNotFoundError as error:
        if error.name != f"{__package__}.voice":
            raise
        return Audio()

    try:
        clips = make_clips(drug.model_dump(mode="json"), language)
        return Audio.model_validate(clips)
    except Exception:
        logger.exception("Voice generation failed; returning plan without audio.")
        return Audio()


def _review_extraction(drugs: list[Drug]) -> Extraction:
    normalized_drugs: list[Drug] = []
    needs_review: list[str] = []

    for index, drug in enumerate(drugs):
        parsed, review_fields = _normalise(drug)
        normalised_data = drug.model_dump(mode="json")
        for field in ("slots", "food", "days", "as_needed", "flags"):
            if field in parsed:
                normalised_data[field] = parsed[field]
        parsed_drug = Drug.model_validate(normalised_data)
        for field in review_fields:
            path = f"drugs[{index}].{field}"
            if path not in needs_review:
                needs_review.append(path)
        for field in ("slots", "food", "days"):
            if getattr(drug, field) != getattr(parsed_drug, field):
                path = f"drugs[{index}].{field}"
                if path not in needs_review:
                    needs_review.append(path)
        for field, confidence in drug.confidence.model_dump().items():
            if confidence < 0.8:
                path = f"drugs[{index}].{field}"
                if path not in needs_review:
                    needs_review.append(path)

        prediction = _model_prediction(drug.sig_text)
        if prediction is not None:
            for field in ("slots", "food", "days", "form"):
                if field not in prediction:
                    continue
                predicted = prediction[field]
                actual = getattr(parsed_drug, field)
                if field == "slots":
                    predicted = Slots.model_validate(predicted)
                if predicted != actual:
                    path = f"drugs[{index}].{field}"
                    if path not in needs_review:
                        needs_review.append(path)
        normalized_drugs.append(parsed_drug)

    return Extraction(drugs=normalized_drugs, needs_review=needs_review)


def _validate_plan(request: PlanRequest) -> None:
    for index, drug in enumerate(request.drugs):
        if any(flag.lower() == "qid" for flag in drug.flags):
            raise HTTPException(
                status_code=422,
                detail=f"Drug {index + 1} uses QID, which is not supported in a picture plan.",
            )
        if drug.days is None and not drug.as_needed:
            raise HTTPException(
                status_code=422,
                detail=f"Drug {index + 1} needs a course duration before a plan can be made.",
            )
        if not drug.as_needed and not any(
            (drug.slots.morning, drug.slots.noon, drug.slots.night)
        ):
            raise HTTPException(
                status_code=422,
                detail=f"Drug {index + 1} needs at least one scheduled dose.",
            )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post(
    "/extract",
    response_model=Extraction,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "multipart/form-data": {
                    "schema": {
                        "type": "object",
                        "required": ["image"],
                        "properties": {
                            "image": {"type": "string", "format": "binary"}
                        },
                    }
                }
            },
        }
    },
)
async def extract_prescription(request: Request) -> Extraction:
    image_bytes, mime_type = await _read_image_upload(request)
    if os.getenv("DEMO_MODE", "0") == "1":
        drugs = _demo_extract(image_bytes)
    else:
        try:
            drugs = extract(image_bytes, mime_type)
        except ExtractionError as error:
            raise HTTPException(status_code=502, detail=str(error)) from error
    return _review_extraction(drugs)


@app.post("/plan", response_model=Plan)
def create_plan(request: PlanRequest) -> Plan:
    _validate_plan(request)
    planned_drugs: list[PlannedDrug] = []

    for index, drug in enumerate(request.drugs):
        colour, shape = marker_for(index)
        try:
            audio = _voice_clips(drug, request.language)
        except Exception:
            logger.exception("Voice integration failed; returning plan without audio.")
            audio = Audio()
        planned_drugs.append(
            PlannedDrug(
                **drug.model_dump(),
                marker_colour=colour,
                marker_shape=shape,
                audio=audio,
            )
        )

    plan = Plan(
        plan_id=str(uuid4()),
        language=request.language,
        drugs=planned_drugs,
    )
    try:
        return store.save(plan)
    except OSError as error:
        logger.exception("Could not save generated plan.")
        raise HTTPException(status_code=500, detail="The plan could not be saved.") from error


@app.get("/plan/{plan_id}", response_model=Plan)
def get_plan(plan_id: str) -> Plan:
    try:
        plan = store.get(plan_id)
    except (OSError, ValidationError, json.JSONDecodeError) as error:
        logger.exception("Stored plan could not be read.")
        raise HTTPException(status_code=500, detail="The stored plan is invalid.") from error
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan not found.")
    return plan
