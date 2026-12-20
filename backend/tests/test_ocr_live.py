"""Optional smoke test of the real backup reader on the invented demo prescription.
Skipped unless OCR_LIVE=1:  OCR_LIVE=1 pytest tests/test_ocr_live.py
"""
import os
from pathlib import Path

import pytest

from app import fallback

pytestmark = pytest.mark.skipif(os.environ.get("OCR_LIVE") != "1", reason="real OCR test is opt-in")

DEMO = Path(__file__).resolve().parents[1] / "fixtures" / "demo_images" / "demo_pharmacist.png"
FIELDS = ("name", "form", "slots", "food", "days")


def test_demo_prescription_is_read_and_fully_flagged():
    drugs, needs_review = fallback.read_prescription(DEMO.read_bytes())
    assert [drug["name"] for drug in drugs] == ["Metformin", "Atorvastatin", "Cetirizine", "Amoxicillin", "Cefalexin"]
    for index, drug in enumerate(drugs):
        assert drug["notes"].startswith(fallback.BACKUP_READER_NOTE)
        assert {f"drugs[{index}].{field}" for field in FIELDS} <= set(needs_review)
