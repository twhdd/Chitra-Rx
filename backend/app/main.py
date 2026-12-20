"""Chitra Rx API, Contract v2.0.0 (docs/contract/API_CONTRACT.md). No endpoint outside the contract."""
import hashlib
import json
import logging
import os
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from . import fallback, ocr, store, voice
from .extract import ExtractionError, extract
from .markers import marker_for
from .models import (
    Audio, ExtractionBody, ExtractionResponse, PlanRequest, PlanResponse, PlannedDrug,
    ReadbackRequest, ReadbackResponse,
)
from .review import review_extraction
from .uploads import read_upload

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

FIXTURE_DIR = Path(__file__).resolve().parent.parent / "fixtures"
SLOTS = ("morning", "noon", "night")

voice.AUDIO_DIR.mkdir(parents=True, exist_ok=True)
# Closed API: no /docs, no /openapi.json, no /health. Any route outside the contract is a 404.
app = FastAPI(title="Chitra Rx API", version="2.0.0", docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/audio", StaticFiles(directory=voice.AUDIO_DIR), name="audio")


def _describe(error: dict) -> str:
    message = str(error["msg"]).removeprefix("Value error, ")
    where = ".".join(str(part) for part in error["loc"] if part != "body")
    return f"{where}: {message}" if where else message


@app.exception_handler(RequestValidationError)
async def invalid_request(_: Request, error: RequestValidationError) -> JSONResponse:
    detail = "; ".join(_describe(item) for item in error.errors()) or "The request is invalid."
    return JSONResponse(status_code=422, content={"detail": detail})


@app.exception_handler(Exception)
async def unexpected(_: Request, error: Exception) -> JSONResponse:
    logger.exception("Unhandled error", exc_info=error)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on the server."})


# ---- POST /extract ----

def _demo_extraction(image_bytes: bytes) -> tuple[list[dict], list[str]]:
    path = FIXTURE_DIR / "demo_responses.json"
    registry = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    saved = registry.get(hashlib.sha256(image_bytes).hexdigest())
    if saved is None:
        raise HTTPException(status_code=404, detail="This image is not registered for demo mode.")
    try:
        body = ExtractionBody.model_validate(saved)
    except ValidationError as error:
        logger.error("Invalid saved demo response: %s", error)
        raise HTTPException(status_code=500, detail="The saved demo response is invalid.") from error
    return body.model_dump(mode="json")["drugs"], body.needs_review  # as saved, never recomputed


def _unreadable(error: Exception, source: str) -> JSONResponse:
    body = {"detail": str(error)}
    if source == "pharmacist_upload":  # lets the pharmacist type the medicines and still call /plan
        body["extraction_id"] = store.put_extraction(source, [], [])
    return JSONResponse(status_code=502, content=body)


@app.post("/extract")
async def extract_prescription(request: Request):
    image_bytes, mime_type, source = await read_upload(request)
    if os.getenv("DEMO_MODE", "0") == "1":
        drugs, needs_review = _demo_extraction(image_bytes)
    else:
        try:
            raw = await run_in_threadpool(extract, image_bytes, mime_type)
            if not raw and source == "pharmacist_upload":
                raise ExtractionError("The reading service found no medicines in the image.")
            drugs, needs_review = await run_in_threadpool(review_extraction, raw)
        except ExtractionError as error:
            if source != "pharmacist_upload":
                return _unreadable(error, source)
            logger.warning("Gemini could not read the image; using the backup reader.")
            try:
                drugs, needs_review = await run_in_threadpool(fallback.read_prescription, image_bytes)
            except (ocr.OcrError, fallback.NoMedicinesFound):
                return _unreadable(error, source)
            except Exception as backup_error:  # best effort: the pharmacist can still type the medicines
                logger.warning("The backup reader failed unexpectedly (%s).", type(backup_error).__name__)
                return _unreadable(error, source)
    extraction_id = store.put_extraction(source, drugs, needs_review)
    return ExtractionResponse(extraction_id=extraction_id, source=source, drugs=drugs, needs_review=needs_review)


# ---- POST /readback ----

@app.post("/readback")
def readback(request: ReadbackRequest) -> ReadbackResponse:
    stored = store.get_extraction(request.extraction_id)
    if stored is None:
        raise HTTPException(status_code=422, detail="Unknown extraction_id.")
    if stored.source != "patient_upload":
        raise HTTPException(status_code=403, detail="Only a patient upload can be read back.")
    try:
        audio = voice.make_readback_clip({"drugs": stored.drugs, "needs_review": stored.needs_review}, request.language.value)
    except Exception:
        logger.exception("Readback voice failed; returning no audio.")
        audio = None
    return ReadbackResponse(language=request.language, audio=audio)


# ---- POST /plan, GET /plan/{id} ----

def _same_instruction(text: str | None) -> str:
    return " ".join((text or "").lower().split())


def _refuse_flagged_instructions(request: PlanRequest, stored: store.StoredExtraction) -> None:
    """A7: a QID or STAT medicine cannot return under a cleaned-up flag list.

    The stored extraction is the only authority. A submitted medicine is refused when its sig_text
    matches a flagged original (contract check 4), or when its name matches one. The name rule means
    nulling, omitting or rewriting sig_text cannot hide a flagged medicine (CONTRACT_VERSION C13).
    """
    by_sig: dict[str, str] = {}
    by_name: dict[str, str] = {}
    for original in stored.drugs:
        flag = next((f for f in ("qid", "stat") if f in (original.get("flags") or [])), None)
        if flag is None:
            continue
        if _same_instruction(original.get("sig_text")):
            by_sig[_same_instruction(original.get("sig_text"))] = flag
        if _same_instruction(original.get("name")):
            by_name[_same_instruction(original.get("name"))] = flag
    for number, drug in enumerate(request.drugs, start=1):
        flag = by_sig.get(_same_instruction(drug.sig_text)) if _same_instruction(drug.sig_text) else None
        flag = flag or by_name.get(_same_instruction(drug.name))
        if flag:
            raise HTTPException(
                status_code=422,
                detail=f"Drug {number} matches a {flag.upper()} medicine on the original reading, "
                       "which is not supported in a picture plan.",
            )


def _dose_audio(drug: PlannedDrug, language: str) -> Audio:
    """Make scheduled-dose clips or one as-needed clip; failures leave audio null."""
    try:
        clips = voice.make_clips(drug.model_dump(mode="json"), language)
        if drug.as_needed:
            return Audio(as_needed=clips.get("as_needed"))
        return Audio(**{slot: clips.get(slot) for slot in SLOTS})
    except Exception:
        logger.exception("Voice failed; planning without audio.")
        return Audio()


@app.post("/plan")
def create_plan(request: PlanRequest):
    stored = store.get_extraction(request.extraction_id)
    if stored is None:
        raise HTTPException(status_code=422, detail="Unknown extraction_id.")
    if stored.source == "patient_upload":
        raise HTTPException(status_code=403, detail="A patient reading cannot become a confirmed plan.")
    _refuse_flagged_instructions(request, stored)

    drugs = []
    for index, drug in enumerate(request.drugs):
        colour, shape = marker_for(index)
        marked = PlannedDrug(**drug.model_dump(), marker_colour=colour, marker_shape=shape, audio=Audio())
        drugs.append(marked.model_copy(update={"audio": _dose_audio(marked, request.language.value)}))
    plan = PlanResponse(plan_id=str(uuid4()), language=request.language, drugs=drugs)
    try:
        store.save(plan)
    except OSError as error:
        logger.exception("Could not save the plan.")
        raise HTTPException(status_code=500, detail="The plan could not be saved.") from error
    return JSONResponse(plan.public())


@app.get("/plan/{plan_id}")
def get_plan(plan_id: str):
    try:
        plan = store.get(plan_id)
    except (OSError, ValueError, ValidationError) as error:
        logger.exception("A stored plan could not be read.")
        raise HTTPException(status_code=500, detail="The stored plan is invalid.") from error
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan not found.")
    return JSONResponse(plan.public())
