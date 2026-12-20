"""Local llama.cpp Qwen: client behaviour and the cross-check. All HTTP is mocked; no model server is needed."""
import json
from pathlib import Path

import httpx
import pytest

from app import qwen, review

FIXTURE_REQUEST = Path(__file__).resolve().parents[2] / "fixtures" / "plan_request.json"
URL = "http://127.0.0.1:8080/v1"
DRUG = {"name": "Paracetamol", "strength": "500 mg", "form": "tablet", "sig_text": "1-0-1 AC x 5d",
        "slots": {"morning": 1, "noon": 0, "night": 1}, "food": "before", "days": 5,
        "as_needed": False, "flags": []}
GOOD_PLAN = {"drug_name": "Paracetamol", "form": "tablet", "morning": 1.0, "noon": 0.0, "night": 1.0,
             "meal": "before_food", "days": 5, "needs_review": False, "review_reason": ""}


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setenv("LOCAL_QWEN_ENABLED", "1")
    qwen.reset()
    yield
    qwen.reset()


def serve(monkeypatch, handler):
    calls = []

    def recording(request):
        calls.append(json.loads(request.content) if request.content else None)
        return handler(request)
    monkeypatch.setattr(qwen, "_transport", httpx.MockTransport(recording))
    qwen.reset()
    return calls


def chat(content, finish_reason="stop"):
    return httpx.Response(200, json={"object": "chat.completion", "choices": [
        {"index": 0, "finish_reason": finish_reason, "message": {"role": "assistant", "content": content}}]})


def reply(text):
    return lambda request: chat(text)


def raising(error):
    def handler(request):
        raise error
    return handler


# ---- connectivity ----

def test_sends_an_openai_chat_completion_and_returns_the_assistant_content(monkeypatch):
    seen = []
    calls = serve(monkeypatch, lambda r: seen.append(str(r.url)) or chat("hello"))
    assert qwen.generate("be brief", "hi", 50) == "hello"
    assert seen == [URL + "/chat/completions"]
    assert calls == [{"model": "local-qwen",
                      "messages": [{"role": "system", "content": "be brief"}, {"role": "user", "content": "hi"}],
                      "max_tokens": 50, "temperature": 0,
                      "chat_template_kwargs": {"enable_thinking": False}}]


def test_cross_check_sends_the_training_system_prompt_and_a_json_user_message(monkeypatch):
    calls = serve(monkeypatch, reply(json.dumps(GOOD_PLAN)))
    qwen.cross_check(DRUG)
    system, user = calls[0]["messages"]
    trained = json.loads(open(FIXTURE_REQUEST.parents[1] / "dataset" / "train.jsonl", encoding="utf-8").readline())
    assert system == trained["messages"][0]
    assert set(json.loads(user["content"])) == {"raw_ocr_line", "gemini_extraction", "shorthand_draft"}


def test_base_url_and_model_come_from_the_environment(monkeypatch):
    seen = []
    calls = serve(monkeypatch, lambda r: seen.append(str(r.url)) or chat("x"))
    monkeypatch.setenv("LOCAL_QWEN_BASE_URL", "http://127.0.0.1:9999/v1/")
    monkeypatch.setenv("LOCAL_QWEN_MODEL", "other")
    qwen.generate("a", "b")
    assert seen == ["http://127.0.0.1:9999/v1/chat/completions"] and calls[0]["model"] == "other"


@pytest.mark.parametrize("value,expected", [(None, 15.0), ("7", 7.0), ("junk", 15.0)])
def test_timeout_is_configurable(monkeypatch, value, expected):
    seen = []
    serve(monkeypatch, lambda r: seen.append(r.extensions["timeout"]["read"]) or chat("x"))
    if value is not None:
        monkeypatch.setenv("LOCAL_QWEN_TIMEOUT", value)
    qwen.generate("a", "b")
    assert seen == [expected]


@pytest.mark.parametrize("handler,expected", [
    (raising(httpx.ConnectError("refused")), qwen.QwenUnavailable),
    (raising(httpx.ReadTimeout("slow")), qwen.QwenUnavailable),
    (lambda r: httpx.Response(503, text="loading model"), qwen.QwenUnavailable),
    (lambda r: httpx.Response(404, text="nope"), qwen.QwenUnavailable),
    (lambda r: httpx.Response(500, text="boom"), qwen.QwenUnavailable),
    (lambda r: httpx.Response(200, text="not json"), qwen.QwenBadResponse),
    (lambda r: httpx.Response(200, json=["list"]), qwen.QwenBadResponse),
    (lambda r: httpx.Response(200, json={"choices": []}), qwen.QwenBadResponse),
    (lambda r: httpx.Response(200, json={"choices": [{}]}), qwen.QwenBadResponse),
    (lambda r: chat(""), qwen.QwenBadResponse),
    (lambda r: chat("   "), qwen.QwenBadResponse),
    (lambda r: chat(None), qwen.QwenBadResponse),
    (lambda r: chat(5), qwen.QwenBadResponse),
    (lambda r: chat('{"morning"', finish_reason="length"), qwen.QwenBadResponse),
])
def test_every_failure_is_a_controlled_error_without_a_retry(monkeypatch, handler, expected):
    calls = serve(monkeypatch, handler)
    with pytest.raises(expected):
        qwen.generate("a", "b")
    assert len(calls) == 1


def test_after_a_failure_the_server_is_skipped_for_a_cooldown(monkeypatch):
    calls = serve(monkeypatch, lambda r: httpx.Response(503))
    for _ in range(2):
        with pytest.raises(qwen.QwenUnavailable):
            qwen.generate("a", "b")
    assert len(calls) == 1


def test_a_bad_answer_does_not_stop_the_next_medicine_being_checked(monkeypatch):
    calls = serve(monkeypatch, reply(""))
    assert [qwen.cross_check(DRUG).outcome for _ in range(2)] == ["invalid", "invalid"] and len(calls) == 2


@pytest.mark.parametrize("value", [None, "", "0", "false"])
def test_disabled_makes_no_request(monkeypatch, value):
    calls = serve(monkeypatch, reply("x"))
    if value is None:
        monkeypatch.delenv("LOCAL_QWEN_ENABLED")
    else:
        monkeypatch.setenv("LOCAL_QWEN_ENABLED", value)
    assert not qwen.enabled()
    with pytest.raises(qwen.QwenUnavailable):
        qwen.generate("a", "b")
    assert qwen.cross_check(DRUG).outcome == "skipped" and calls == []


# ---- the cross-check ----

def plan_reply(**changes):
    return reply(json.dumps({**GOOD_PLAN, **changes}))


def check(monkeypatch, handler):
    serve(monkeypatch, handler)
    return qwen.cross_check(DRUG)


def test_agreement_flags_nothing(monkeypatch):
    assert check(monkeypatch, plan_reply()) == qwen.CrossCheck("agree", set())


def test_markdown_fenced_json_is_accepted(monkeypatch):
    assert check(monkeypatch, reply("```json\n" + json.dumps(GOOD_PLAN) + "\n```")).outcome == "agree"


@pytest.mark.parametrize("changes,fields", [
    ({"noon": 1.0}, {"slots"}), ({"morning": 0.5}, {"slots"}), ({"night": None}, {"slots"}),
    ({"meal": "after_food"}, {"food"}), ({"meal": "anytime"}, {"food"}), ({"days": 7}, {"days"}),
    ({"noon": 1.0, "days": 3, "meal": "after_food"}, {"slots", "days", "food"}),
])
def test_disagreement_flags_the_fields_that_differ(monkeypatch, changes, fields):
    result = check(monkeypatch, plan_reply(**changes))
    assert result.outcome == "disagree" and result.fields == fields


def test_null_form_or_name_echoed_by_the_model_is_not_invalid(monkeypatch):
    """Gemini often cannot read the form; the model then echoes null. Form and name are never compared."""
    assert check(monkeypatch, plan_reply(form=None, drug_name=None)) == qwen.CrossCheck("agree", set())


def test_models_free_text_needs_review_opinion_alone_flags_nothing(monkeypatch):
    """Qwen often says "unusual dose" or "ambiguous"; only values that differ from the parser count."""
    result = check(monkeypatch, plan_reply(needs_review=True, review_reason="1/2 tab is unusual for this medicine"))
    assert result == qwen.CrossCheck("agree", set())


@pytest.mark.parametrize("text", [
    "not json at all", "[]", '{"drug_name": "x"}',
    json.dumps({**GOOD_PLAN, "extra": 1}),                    # unexpected field
    json.dumps({**GOOD_PLAN, "morning": "1"}),                # string is not coerced
    json.dumps({**GOOD_PLAN, "meal": "whenever"}),
    json.dumps({**GOOD_PLAN, "morning": -1}),
    json.dumps({**GOOD_PLAN, "days": 0}),
    json.dumps({**GOOD_PLAN, "needs_review": "no"}),
    json.dumps({"drug_name": "P", "strength": "500 mg", "form": "tablet", "frequency_code": "1-0-1",
                "food_code": "AC", "days": 5, "needs_review": False, "valid": True}),  # the real "no draft" shape
])
def test_invalid_output_is_rejected_and_flags_the_schedule(monkeypatch, text):
    result = check(monkeypatch, reply(text))
    assert result.outcome == "invalid" and result.fields == {"slots"}


def test_unavailable_qwen_adds_no_flags(monkeypatch):
    result = check(monkeypatch, lambda r: httpx.Response(503))
    assert result == qwen.CrossCheck("unavailable", set())


def test_only_the_dosing_text_is_sent_and_the_draft_is_the_deterministic_result(monkeypatch):
    calls = serve(monkeypatch, plan_reply())
    qwen.cross_check({**DRUG, "notes": "patient John Doe", "confidence": {"name": 1}})
    sent = json.loads(calls[0]["messages"][1]["content"])
    assert set(sent) == {"raw_ocr_line", "gemini_extraction", "shorthand_draft"}
    assert "John" not in json.dumps(calls[0])
    assert sent["shorthand_draft"] == {**GOOD_PLAN, "needs_review": False, "review_reason": ""}
    assert "Paracetamol" in sent["raw_ocr_line"] and "1-0-1 AC x 5d" in sent["raw_ocr_line"]


@pytest.mark.parametrize("drug", [
    {**DRUG, "slots": None}, {**DRUG, "as_needed": True, "slots": None},
    {**DRUG, "flags": ["qid"]}, {**DRUG, "flags": ["stat"]}, {**DRUG, "sig_text": None},
])
def test_nothing_to_compare_means_no_request(monkeypatch, drug):
    calls = serve(monkeypatch, plan_reply())
    assert qwen.cross_check(drug).outcome == "skipped" and calls == []


@pytest.mark.parametrize("changes,fields", [
    ({"form": "syrup"}, {"form"}), ({"drug_name": "Ibuprofen"}, {"name"}), ({"drug_name": " paracetamol "}, set()),
])
def test_a_different_form_or_name_is_flagged(monkeypatch, changes, fields):
    assert check(monkeypatch, plan_reply(**changes)).fields == fields


# ---- inside the review pipeline ----

RAW = {"name": "Paracetamol", "strength": "500 mg", "form": "tablet", "sig_text": "1-0-1 AC x 5d",
       "confidence": {"name": 1, "slots": 1, "food": 1, "days": 1}}


def test_qwen_disagreement_flags_but_never_changes_the_deterministic_values(monkeypatch):
    serve(monkeypatch, plan_reply(morning=1.0, noon=1.0, night=1.0, days=9, meal="after_food"))
    drugs, needs_review = review.review_extraction([RAW])
    assert drugs[0]["slots"] == {"morning": 1, "noon": 0, "night": 1}
    assert drugs[0]["food"] == "before" and drugs[0]["days"] == 5
    assert set(needs_review) == {"drugs[0].slots", "drugs[0].food", "drugs[0].days"}


def test_qwen_agreement_does_not_clear_an_existing_flag(monkeypatch):
    serve(monkeypatch, plan_reply())
    low = {**RAW, "confidence": {**RAW["confidence"], "slots": 0.2}}
    assert "drugs[0].slots" in review.review_extraction([low])[1]


def test_qwen_agreement_leaves_a_clean_drug_unflagged(monkeypatch):
    serve(monkeypatch, plan_reply())
    assert review.review_extraction([RAW])[1] == []


def test_qwen_down_leaves_the_deterministic_result_and_flags_untouched(monkeypatch):
    serve(monkeypatch, lambda r: httpx.Response(503))
    with_qwen = review.review_extraction([RAW])
    monkeypatch.setenv("LOCAL_QWEN_ENABLED", "0")
    assert with_qwen == review.review_extraction([RAW])


def test_several_medicines_are_all_cross_checked(monkeypatch):
    calls = serve(monkeypatch, plan_reply())
    review.review_extraction([RAW, {**RAW, "name": "Ibuprofen"}])
    assert len(calls) == 2


# ---- through the real /extract route ----

def test_extract_route_flags_a_qwen_disagreement_and_survives_qwen_being_down(client, monkeypatch):
    from app import main
    monkeypatch.setattr(main, "extract", lambda image, mime="image/jpeg": [dict(RAW)])
    png = b"\x89PNG\r\n\x1a\n" + b"image-bytes"

    def post():
        return client.post("/extract", files={"image": ("p.png", png, "image/png")}, data={"mode": "pharmacist"})
    serve(monkeypatch, plan_reply(noon=1.0))
    body = post().json()
    assert body["drugs"][0]["slots"] == {"morning": 1, "noon": 0, "night": 1}
    assert body["needs_review"] == ["drugs[0].slots"]
    serve(monkeypatch, lambda r: httpx.Response(503))
    down = post()
    assert down.status_code == 200 and down.json()["needs_review"] == [] and down.json()["status"] == "unverified"


def test_qwen_cannot_make_a_patient_upload_into_a_plan(client, monkeypatch):
    from app import main, store
    serve(monkeypatch, plan_reply())
    extraction_id = store.put_extraction("patient_upload", [dict(DRUG)], [])
    request = json.loads(open(FIXTURE_REQUEST, encoding="utf-8").read())
    request["extraction_id"] = extraction_id
    assert client.post("/plan", json=request).status_code == 403
