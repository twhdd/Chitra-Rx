"""Optional smoke test against the real Kaggle notebook. Skipped unless KAGGLE_QWEN_LIVE=1 and KAGGLE_QWEN_URL are set.
Sends one invented dosing line, never patient data:  KAGGLE_QWEN_LIVE=1 KAGGLE_QWEN_URL=https://... pytest tests/test_qwen_live.py
"""
import os

import pytest

from app import qwen

LIVE_URL = os.environ.get("KAGGLE_QWEN_URL", "")  # read at import, before conftest clears KAGGLE_* for isolation
pytestmark = pytest.mark.skipif(not (os.environ.get("KAGGLE_QWEN_LIVE") == "1" and LIVE_URL),
                                reason="live Kaggle smoke test is opt-in")


@pytest.fixture(autouse=True)
def live_env(monkeypatch):
    monkeypatch.setenv("KAGGLE_QWEN_URL", LIVE_URL)
    qwen.reset()


def test_live_cross_check_agrees_on_a_simple_invented_line():
    drug = {"name": "Paracetamol", "strength": "500 mg", "form": "tablet", "sig_text": "1-0-1 AC x 5d",
            "slots": {"morning": 1, "noon": 0, "night": 1}, "food": "before", "days": 5, "as_needed": False, "flags": []}
    assert qwen.cross_check(drug).outcome in {"agree", "disagree"}  # reachable and a valid plan came back
