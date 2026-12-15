"""BE-04: DEMO_MODE=1 answers /extract from the shipped registry, offline, never for another image."""
import hashlib
import json
from pathlib import Path

import pytest

from app import main
from conftest import assert_matches

SHIPPED = Path(main.FIXTURE_DIR)  # read at import, before conftest points FIXTURE_DIR at a temp folder
CONTRACT_FIXTURES = SHIPPED.parent.parent / "fixtures"
IMAGES = sorted((SHIPPED / "demo_images").glob("*.png"))
REGISTRY = json.loads((SHIPPED / "demo_responses.json").read_text(encoding="utf-8"))


@pytest.fixture
def demo(client, monkeypatch):
    monkeypatch.setenv("DEMO_MODE", "1")
    monkeypatch.setattr(main, "FIXTURE_DIR", SHIPPED)
    for key in ("GEMINI_API_KEY", "ELEVENLABS_API_KEY"):
        monkeypatch.delenv(key, raising=False)

    def never(*_):
        raise AssertionError("demo mode must not call Gemini")
    monkeypatch.setattr(main, "extract", never)
    return client


def post(client, image: Path, mode="pharmacist", data=None):
    return client.post("/extract", files={"image": (image.name, data or image.read_bytes(), "image/png")}, data={"mode": mode})


def test_every_demo_image_is_registered_and_every_registry_entry_has_an_image():
    assert len(IMAGES) >= 2
    assert {hashlib.sha256(p.read_bytes()).hexdigest() for p in IMAGES} == set(REGISTRY)


@pytest.mark.parametrize("image", IMAGES, ids=lambda p: p.stem)
@pytest.mark.parametrize("mode,source", [("pharmacist", "pharmacist_upload"), ("patient", "patient_upload")])
def test_demo_image_returns_a_valid_unverified_extraction_without_credentials(demo, image, mode, source):
    response = post(demo, image, mode)
    body = response.json()
    assert response.status_code == 200
    assert_matches("ExtractionResponse", body)
    assert body["status"] == "unverified" and body["source"] == source
    saved = REGISTRY[hashlib.sha256(image.read_bytes()).hexdigest()]
    assert body["drugs"] == saved["drugs"] and body["needs_review"] == saved["needs_review"]


def test_each_request_gets_a_new_extraction_id(demo):
    assert post(demo, IMAGES[0]).json()["extraction_id"] != post(demo, IMAGES[0]).json()["extraction_id"]


def test_unknown_image_is_404_and_never_another_prescriptions_result(demo):
    response = post(demo, IMAGES[0], data=IMAGES[0].read_bytes() + b"\x00")
    assert response.status_code == 404 and set(response.json()) == {"detail"}


def test_patient_demo_cannot_become_a_verified_plan(demo):
    extraction_id = post(demo, IMAGES[-1], "patient").json()["extraction_id"]
    request = json.loads((CONTRACT_FIXTURES / "plan_request.json").read_text(encoding="utf-8"))
    request["extraction_id"] = extraction_id
    assert demo.post("/plan", json=request).status_code == 403


def test_only_a_pharmacist_confirmed_plan_is_verified(demo):
    """The demo extraction is unverified; only POST /plan on a pharmacist upload makes a verified plan."""
    extraction_id = post(demo, IMAGES[0]).json()["extraction_id"]
    request = json.loads((CONTRACT_FIXTURES / "plan_request.json").read_text(encoding="utf-8"))
    request["extraction_id"] = extraction_id
    response = demo.post("/plan", json=request)
    assert response.status_code == 200
    assert_matches("PlanResponse", response.json())
    assert response.json()["status"] == "verified" and response.json()["source"] == "pharmacist_review"
