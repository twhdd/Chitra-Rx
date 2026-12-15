"""The five endpoints against the frozen contract (docs/contract/API_CONTRACT.md) and schema.json."""
import copy
import hashlib
import json

import pytest

from app import main, store
from app.extract import ExtractionError

from conftest import assert_matches, fixture

PNG = b"\x89PNG\r\n\x1a\n" + b"image-bytes"
GOOD_DRUG = {"name": "Metformin", "strength": "500 mg", "form": "tablet", "sig_text": "1-0-1 AC x 1/12",
             "slots": {"morning": 1, "noon": 0, "night": 1}, "food": "before", "days": 30,
             "as_needed": False, "flags": [], "notes": "",
             "confidence": {"name": 0.97, "slots": 0.92, "food": 0.95, "days": 0.91}}


@pytest.fixture
def gemini(monkeypatch):
    """Replaces Gemini. Set gemini.drugs to what the model 'read'."""
    class Stub:
        drugs = [copy.deepcopy(GOOD_DRUG)]
        error = None
    stub = Stub()

    def fake(image, mime="image/jpeg"):
        if stub.error:
            raise ExtractionError(stub.error)
        return copy.deepcopy(stub.drugs)
    monkeypatch.setattr(main, "extract", fake)
    return stub


def upload(client, mode="pharmacist", data=PNG, mime="image/png", **kw):
    fields = {} if mode is None else {"mode": mode}
    return client.post("/extract", files={"image": ("p.png", data, mime)}, data=fields, **kw)


def seed(source="pharmacist_upload", name="prescription.json", extraction_id="3b9f1c52-7a4e-4d0b-9c61-2e8f5a7d4b10"):
    frozen = fixture(name)
    return store.put_extraction(source, frozen["drugs"], frozen["needs_review"], extraction_id)


# ---- /extract ----

@pytest.mark.parametrize("mode, source", [("pharmacist", "pharmacist_upload"), ("patient", "patient_upload")])
def test_extract_is_always_unverified_and_server_sets_source(client, gemini, mode, source):
    body = upload(client, mode).json()
    assert_matches("ExtractionResponse", body)
    assert (body["status"], body["source"]) == ("unverified", source)


def test_every_extraction_gets_a_new_id_and_is_stored(client, gemini):
    first, second = upload(client).json(), upload(client).json()
    assert first["extraction_id"] != second["extraction_id"]
    assert store.get_extraction(first["extraction_id"]).source == "pharmacist_upload"


@pytest.mark.parametrize("mode", [None, "doctor", ""])
def test_missing_or_bad_mode_is_422(client, gemini, mode):
    response = upload(client, mode)
    assert response.status_code == 422 and isinstance(response.json()["detail"], str)


def test_client_cannot_set_status_or_source(client, gemini):
    response = client.post("/extract", files={"image": ("p.png", PNG, "image/png")},
                           data={"mode": "patient", "source": "pharmacist_upload", "status": "verified"})
    assert response.json()["source"] == "patient_upload" and response.json()["status"] == "unverified"


def test_unreadable_gemini_values_stay_null(client, gemini):
    gemini.drugs = [{**GOOD_DRUG, "sig_text": "QID x 5/7", "slots": None, "food": None, "days": None}]
    drug = upload(client).json()["drugs"][0]
    assert (drug["slots"], drug["days"]) == (None, 5)  # null, not a 0-0-0 or 1-1-1 default
    assert drug["food"] is None
    assert drug["flags"] == ["qid"]


@pytest.mark.parametrize("kwargs, status", [
    ({"data": b""}, 400), ({"mime": "application/pdf"}, 415), ({"data": b"x" * (10 * 1024 * 1024 + 1)}, 413)])
def test_bad_uploads(client, gemini, kwargs, status):
    response = upload(client, **kwargs)
    assert response.status_code == status and set(response.json()) == {"detail"}


def test_not_multipart_is_415_and_two_images_is_400(client, gemini):
    assert client.post("/extract", json={"mode": "patient"}).status_code == 415
    two = client.post("/extract", files=[("image", ("a.png", PNG, "image/png")), ("image", ("b.png", PNG, "image/png"))],
                      data={"mode": "patient"})
    assert two.status_code == 400


def test_pharmacist_502_carries_a_usable_extraction_id(client, gemini):
    gemini.error = "The reading service could not read the image."
    response = upload(client, "pharmacist")
    body = response.json()
    assert response.status_code == 502 and set(body) == {"detail", "extraction_id"}
    assert_matches("ErrorResponse", body)
    assert store.get_extraction(body["extraction_id"]).drugs == []


def test_patient_502_has_no_extraction_id(client, gemini):
    gemini.error = "The reading service could not read the image."
    response = upload(client, "patient")
    assert response.status_code == 502 and set(response.json()) == {"detail"}


def test_the_photo_is_never_written_to_disk(client, gemini, tmp_path):
    upload(client)
    assert not [p for p in tmp_path.rglob("*") if p.is_file() and PNG in p.read_bytes()]


# ---- demo mode ----

def test_demo_mode_returns_saved_response_as_saved_and_never_another_image(client, monkeypatch, tmp_path):
    saved = fixture("prescription.json")
    (tmp_path / "fixtures").mkdir()
    (tmp_path / "fixtures" / "demo_responses.json").write_text(json.dumps(
        {hashlib.sha256(PNG).hexdigest(): {"drugs": saved["drugs"], "needs_review": saved["needs_review"]}}), encoding="utf-8")
    monkeypatch.setenv("DEMO_MODE", "1")
    body = upload(client, "patient").json()
    assert_matches("ExtractionResponse", body)
    assert body["drugs"] == saved["drugs"] and body["needs_review"] == saved["needs_review"]
    assert body["source"] == "patient_upload" and body["extraction_id"] != upload(client).json()["extraction_id"]
    other = upload(client, data=PNG + b"x")
    assert other.status_code == 404 and set(other.json()) == {"detail"}


# ---- /readback ----

def test_readback_for_patient_extraction(client, spoken):
    extraction_id = seed("patient_upload", "prescription_patient.json")
    response = client.post("/readback", json={"extraction_id": extraction_id, "language": "en"})
    body = response.json()
    assert response.status_code == 200 and body["audio"].startswith("/audio/")
    assert_matches("ReadbackResponse", body)
    text = spoken[0][1]
    assert text.startswith("This is what the computer read. A pharmacist has not checked it.")
    assert "take" not in text.lower() and "could not read" in text


def test_readback_refuses_pharmacist_extraction(client, spoken):
    response = client.post("/readback", json={"extraction_id": seed(), "language": "en"})
    assert response.status_code == 403 and spoken == []


@pytest.mark.parametrize("body", [{"extraction_id": "unknown-id-1234", "language": "en"},
                                  {"language": "en"}, {"extraction_id": "3b9f1c52-7a4e", "language": "fr"},
                                  {"extraction_id": "3b9f1c52-7a4e", "language": "en", "drugs": []}])
def test_readback_bad_requests_are_422(client, spoken, body):
    response = client.post("/readback", json=body)
    assert response.status_code == 422 and isinstance(response.json()["detail"], str)


def test_readback_voice_failure_is_200_with_null_audio(client, monkeypatch):
    from app import voice
    monkeypatch.setattr(voice, "_audio_bytes", lambda *a: None)
    response = client.post("/readback", json={"extraction_id": seed("patient_upload", "prescription_patient.json"), "language": "ta"})
    assert response.status_code == 200 and response.json()["audio"] is None


# ---- /plan ----

def plan_request():
    return fixture("plan_request.json")


def test_plan_matches_the_frozen_fixture_shape(client, spoken):
    seed()
    response = client.post("/plan", json=plan_request())
    body = response.json()
    assert response.status_code == 200
    assert_matches("PlanResponse", body)
    assert (body["status"], body["source"]) == ("verified", "pharmacist_review")
    assert [(d["marker_colour"], d["marker_shape"]) for d in body["drugs"]] == [
        ("blue", "circle"), ("orange", "square"), ("black", "triangle"), ("yellow", "star")]


def test_dose_audio_names_the_marker_and_as_needed_gets_one_clip(client, spoken):
    seed()
    request = {**plan_request(), "language": "en"}
    body = client.post("/plan", json=request).json()
    texts = [t for _, t in spoken]
    assert any("blue circle sticker" in t and "one tablet before food, in the morning" in t for t in texts)
    assert not any("ask the pharmacist" in t.lower() for t in texts)
    assert sum("only when you need it" in t for t in texts) == 1
    cetirizine = body["drugs"][2]
    assert set(cetirizine["audio"]) == {"morning", "noon", "night", "as_needed"}
    assert all(cetirizine["audio"][slot] is None for slot in ("morning", "noon", "night"))
    assert cetirizine["audio"]["as_needed"].startswith("/audio/")
    assert body["drugs"][1]["audio"]["morning"] is None and body["drugs"][1]["audio"]["night"].startswith("/audio/")
    assert body["drugs"][1]["audio"]["as_needed"] is None


def test_scheduled_medicines_have_null_as_needed_audio(client, spoken):
    seed()
    body = client.post("/plan", json=plan_request()).json()
    scheduled = [drug for drug in body["drugs"] if not drug["as_needed"]]
    assert scheduled and all(drug["audio"]["as_needed"] is None for drug in scheduled)


def test_plan_is_still_made_when_voice_fails(client, monkeypatch):
    from app import voice
    monkeypatch.setattr(voice, "_audio_bytes", lambda *a: None)
    seed()
    response = client.post("/plan", json=plan_request())
    assert response.status_code == 200
    assert all(v is None for d in response.json()["drugs"] for v in d["audio"].values())
    assert all("as_needed" in d["audio"] for d in response.json()["drugs"])


def test_patient_extraction_can_never_become_a_plan(client, spoken):
    extraction_id = seed("patient_upload", "prescription_patient.json")
    request = {**plan_request(), "extraction_id": extraction_id}
    assert client.post("/plan", json=request).status_code == 403
    assert spoken == []


def test_unknown_extraction_is_422_and_unknown_wins_over_nothing(client, spoken):
    assert client.post("/plan", json=plan_request()).status_code == 422


@pytest.mark.parametrize("field", ["status", "source", "confirmed", "needs_review", "marker_colour", "audio"])
def test_extra_fields_are_422_at_top_level_and_per_drug(client, spoken, field):
    seed()
    top = {**plan_request(), field: "x"}
    drug = plan_request()
    drug["drugs"][0][field] = "x"
    assert client.post("/plan", json=top).status_code == 422
    assert client.post("/plan", json=drug).status_code == 422


def test_body_shape_is_checked_before_the_patient_403(client, spoken):
    extraction_id = seed("patient_upload", "prescription_patient.json")
    assert client.post("/plan", json={"extraction_id": extraction_id, "language": "en", "drugs": []}).status_code == 422


def mutate(**changes):
    request = plan_request()
    request["drugs"][0].update(changes)
    return request


@pytest.mark.parametrize("request_body, fragment", [
    (mutate(flags=["qid"]), "Drug 1 uses QID"),
    (mutate(flags=["stat"]), "Drug 1 uses STAT"),
    (mutate(days=None), "course duration"),
    (mutate(slots={"morning": 0, "noon": 0, "night": 0}), "at least one scheduled dose"),
    (mutate(slots=None), "needs a schedule"),
    (mutate(as_needed=True), "as-needed"),
    (mutate(slots={"morning": 0.25, "noon": 0, "night": 0}), "slots"),
    (mutate(slots={"morning": 5, "noon": 0, "night": 0}), "slots"),
    (mutate(name=""), "name"),
    (mutate(form=None), "form"),
    (mutate(food=None), "food"),
])
def test_refused_medicines_are_422_with_a_readable_message(client, spoken, request_body, fragment):
    seed()
    response = client.post("/plan", json=request_body)
    assert response.status_code == 422 and set(response.json()) == {"detail"}
    assert fragment in response.json()["detail"]


def test_nan_and_infinity_are_422_not_500(client, spoken):
    seed()
    for raw in ('{"morning": NaN, "noon": 0, "night": 0}', '{"morning": Infinity, "noon": 0, "night": 0}'):
        body = '{"extraction_id":"3b9f1c52-7a4e-4d0b-9c61-2e8f5a7d4b10","language":"en","drugs":[%s]}' % (
            json.dumps({**plan_request()["drugs"][0], "slots": "SLOTS"}).replace('"SLOTS"', raw))
        assert client.post("/plan", content=body, headers={"content-type": "application/json"}).status_code == 422


def test_qid_drug_cannot_come_back_under_a_new_flag(client, spoken):
    """A7: the server compares against the stored extraction, not only the client's flags."""
    seed()
    qid = fixture("prescription.json")["drugs"][4]
    request = plan_request()
    request["drugs"][0] = {**request["drugs"][0], "name": "Cefalexin", "sig_text": "  qid   X 5/7 ", "flags": [],
                           "slots": {"morning": 1, "noon": 1, "night": 1}, "days": 5}
    assert qid["flags"] == ["qid"]
    response = client.post("/plan", json=request)
    assert response.status_code == 422 and "QID" in response.json()["detail"]


def test_stat_drug_cannot_come_back_under_a_new_flag(client, spoken):
    extraction_id = store.put_extraction(
        "pharmacist_upload",
        [{"sig_text": "STAT x 1", "flags": ["stat"]}],
        [],
    )
    request = plan_request()
    request["extraction_id"] = extraction_id
    request["drugs"][0] = {
        **request["drugs"][0],
        "sig_text": " stat   X 1 ",
        "flags": [],
    }
    response = client.post("/plan", json=request)
    assert response.status_code == 422 and "STAT" in response.json()["detail"]


def test_a_stored_extraction_can_make_more_than_one_plan(client, spoken):
    seed()
    ids = {client.post("/plan", json=plan_request()).json()["plan_id"] for _ in range(2)}
    assert len(ids) == 2


# ---- GET /plan ----

def test_saved_plan_is_returned_unchanged(client, spoken):
    seed()
    created = client.post("/plan", json=plan_request()).json()
    fetched = client.get(f"/plan/{created['plan_id']}")
    assert fetched.status_code == 200 and fetched.json() == created
    assert_matches("PlanResponse", fetched.json())


@pytest.mark.parametrize("plan_id", ["d41e7a68-5c29-4f83-a1b6-0c9e3d7f2a55", "../secret", "x"])
def test_unknown_or_malformed_plan_is_404(client, plan_id):
    response = client.get(f"/plan/{plan_id}")
    assert response.status_code == 404 and set(response.json()) == {"detail"}


def test_corrupt_saved_plan_is_500_with_detail(client, spoken):
    seed()
    plan_id = client.post("/plan", json=plan_request()).json()["plan_id"]
    (store.DATA_DIR / f"{plan_id}.json").write_text("{not json", encoding="utf-8")
    response = client.get(f"/plan/{plan_id}")
    assert response.status_code == 500 and set(response.json()) == {"detail"}


def test_saved_plan_with_as_needed_audio_on_scheduled_drug_is_500(client, spoken):
    seed()
    created = client.post("/plan", json=plan_request()).json()
    path = store.DATA_DIR / f"{created['plan_id']}.json"
    saved = json.loads(path.read_text(encoding="utf-8"))
    saved["drugs"][0]["audio"]["as_needed"] = "/audio/not-applicable.mp3"
    path.write_text(json.dumps(saved), encoding="utf-8")
    response = client.get(f"/plan/{created['plan_id']}")
    assert response.status_code == 500 and set(response.json()) == {"detail"}


# ---- routes that must not exist ----

@pytest.mark.parametrize("path", ["/preview-plan", "/health", "/openapi.json", "/docs", "/demo/verified-plan"])
def test_routes_outside_the_contract_are_404(client, path):
    assert client.post(path, json={}).status_code == 404
    assert client.get(path).status_code == 404


def test_extract_keeps_the_schedule_when_only_the_duration_is_unreadable(client, gemini):
    gemini.drugs = [{**GOOD_DRUG, "name": "Amoxicillin", "form": "capsule", "sig_text": "1-1-1 x ?",
                     "slots": {"morning": 1, "noon": 1, "night": 1}, "food": None, "days": None,
                     "confidence": {"name": 0.91, "slots": 0.86, "food": 0.2, "days": 0.3}}]
    body = upload(client).json()
    assert_matches("ExtractionResponse", body)
    assert body["drugs"][0]["slots"] == {"morning": 1, "noon": 1, "night": 1}
    assert body["needs_review"] == ["drugs[0].food", "drugs[0].days"]
