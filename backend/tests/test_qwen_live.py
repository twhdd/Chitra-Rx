"""Optional smoke test against the local llama.cpp server. Skipped unless LOCAL_QWEN_LIVE=1.
Sends invented dosing lines, never patient data:  LOCAL_QWEN_LIVE=1 pytest tests/test_qwen_live.py
"""
import os

import pytest

from app import qwen

pytestmark = pytest.mark.skipif(os.environ.get("LOCAL_QWEN_LIVE") != "1", reason="live local model test is opt-in")

DRUG = {"name": "Paracetamol", "strength": "500 mg", "form": "tablet", "sig_text": "1-0-1 AC x 5d",
        "slots": {"morning": 1, "noon": 0, "night": 1}, "food": "before", "days": 5, "as_needed": False, "flags": []}


@pytest.fixture(autouse=True)
def live_env(monkeypatch):
    monkeypatch.setenv("LOCAL_QWEN_ENABLED", "1")
    qwen.reset()


def test_live_correct_draft_is_agreed():
    assert qwen.cross_check(DRUG).outcome == "agree"


def test_live_wrong_draft_is_caught():
    wrong = {**DRUG, "slots": {"morning": 1, "noon": 1, "night": 1}}
    drug = {**wrong, "sig_text": "1-0-1 AC x 5d"}
    result = qwen.cross_check(drug)
    assert result.outcome == "disagree" and "slots" in result.fields
