"""BE-01: A7 cannot be bypassed by omitting, nulling or altering sig_text (stricter than C5, see CONTRACT_VERSION C13)."""
import pytest

from app import store
from conftest import fixture


def seed_flagged(flag="qid", sig="QID x 5/7", name="Cefalexin"):
    return store.put_extraction(
        "pharmacist_upload",
        [{"name": name, "sig_text": sig, "flags": [flag]},
         {"name": "Metformin", "sig_text": "1-0-1 AC x 1/12", "flags": []}],
        [],
    )


def request_with(extraction_id, **changes):
    request = fixture("plan_request.json")
    request["extraction_id"] = extraction_id
    drug = {**request["drugs"][0], "flags": [], "slots": {"morning": 1, "noon": 1, "night": 1}, "days": 5}
    drug.update(changes)
    request["drugs"] = [{k: v for k, v in drug.items() if v != "OMIT"}]
    return request


@pytest.mark.parametrize("sig", [None, "OMIT", "", "   ", "1-1-1 x 5/7", "1 tab BD"])
@pytest.mark.parametrize("name", ["Cefalexin", "  cefalexin ", "CEFALEXIN"])
def test_flagged_medicine_is_refused_whatever_happens_to_sig_text(client, spoken, sig, name):
    extraction_id = seed_flagged()
    response = client.post("/plan", json=request_with(extraction_id, name=name, sig_text=sig))
    assert response.status_code == 422 and "QID" in response.json()["detail"]


@pytest.mark.parametrize("sig", ["QID x 5/7", "  qid   X 5/7 "])
def test_matching_sig_text_is_still_refused(client, spoken, sig):
    extraction_id = seed_flagged()
    response = client.post("/plan", json=request_with(extraction_id, name="Something else", sig_text=sig))
    assert response.status_code == 422 and "QID" in response.json()["detail"]


def test_stat_is_refused_when_sig_text_is_removed(client, spoken):
    extraction_id = seed_flagged("stat", "STAT x 1", "Ceftriaxone")
    response = client.post("/plan", json=request_with(extraction_id, name="Ceftriaxone", sig_text=None))
    assert response.status_code == 422 and "STAT" in response.json()["detail"]


def test_flagged_medicine_with_no_sig_text_on_the_original_is_still_caught_by_name(client, spoken):
    extraction_id = store.put_extraction("pharmacist_upload", [{"name": "Cefalexin", "sig_text": None, "flags": ["qid"]}], [])
    response = client.post("/plan", json=request_with(extraction_id, name="Cefalexin", sig_text=None))
    assert response.status_code == 422


@pytest.mark.parametrize("sig", [None, "OMIT", "1-0-1 AC x 1/12", "1-0-1 after food"])
def test_unflagged_medicine_can_still_be_planned(client, spoken, sig):
    extraction_id = seed_flagged()
    response = client.post("/plan", json=request_with(
        extraction_id, name="Metformin", sig_text=sig, slots={"morning": 1, "noon": 0, "night": 1}))
    assert response.status_code == 200 and response.json()["status"] == "verified"


def test_extraction_without_flagged_medicines_is_unaffected(client, spoken):
    extraction_id = store.put_extraction("pharmacist_upload", [{"name": "Metformin", "sig_text": "x", "flags": []}], [])
    response = client.post("/plan", json=request_with(extraction_id, name="Metformin", sig_text=None))
    assert response.status_code == 200
