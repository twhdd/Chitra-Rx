"""The backup reader's medicine splitter and forced review, with OCR replaced by fixed lines."""
import pytest

from app import fallback, ocr

FIELDS = ("name", "form", "slots", "food", "days")


def read(monkeypatch, lines):
    monkeypatch.setattr(fallback.ocr, "read_lines", lambda image: lines)
    return fallback.read_prescription(b"image")


def test_form_word_line_becomes_a_drug():
    [drug] = fallback.split_medicines(["Tab Dolo 650 1-0-1 AC x 5d"])
    assert (drug["name"], drug["form"], drug["sig_text"]) == ("Dolo 650", "tablet", "1-0-1 AC x 5d")


def test_strength_with_unit_is_split_from_the_name():
    [drug] = fallback.split_medicines(["Cap Omez 20 mg OD x 7d"])
    assert (drug["name"], drug["strength"], drug["form"]) == ("Omez", "20 mg", "capsule")


def test_line_without_form_word_but_with_a_dose_token_is_a_drug():
    [drug] = fallback.split_medicines(["Pantop DSR BD x 5d"])
    assert (drug["name"], drug["sig_text"]) == ("Pantop DSR", "BD x 5d")


def test_plain_text_lines_are_ignored():
    drugs = fallback.split_medicines(["Dr. A Kumar", "Date: 12/03/2026", "Tab Dolo 650 1-0-1 x 5d"])
    assert [d["name"] for d in drugs] == ["Dolo 650"]


@pytest.mark.parametrize("line", ["Date: 12-03-2026", "12-03-2026", "Ph 044-2345-6789", "Reg No 12-34-5678"])
def test_dates_and_phone_numbers_are_not_medicines(line):
    assert fallback.split_medicines([line]) == []


def test_half_doses_in_a_dose_pattern_still_count():
    [drug] = fallback.split_medicines(["Tab Telma 40 1-0-1/2 AC x 5d"])
    assert drug["sig_text"] == "1-0-1/2 AC x 5d"


def test_instruction_on_the_next_line_pairs_with_the_name():
    [drug] = fallback.split_medicines(["Tab Dolo 650", "1-0-1 AC x 5d"])
    assert (drug["name"], drug["sig_text"]) == ("Dolo 650", "1-0-1 AC x 5d")


def test_numbered_list_lines_from_a_real_scan_are_drugs_and_the_header_is_not():
    lines = [
        "DEMO -NOT A REAL PRESCRIPTION",
        "Pharmacist demo: five medicines, including SOS and QID",
        "1. Metformin 500 mg 1-0-1 AC x 1/12",
        "3. Cetirizine 10 mg 1 tab SOS",
        "5. Cefalexin 250 mg QID x 5/7",
    ]
    drugs = fallback.split_medicines(lines)
    assert [d["name"] for d in drugs] == ["Metformin", "Cetirizine", "Cefalexin"]
    assert drugs[0]["strength"] == "500 mg" and drugs[0]["sig_text"] == "1-0-1 AC x 1/12"


def test_splitter_leaves_every_decision_field_empty_and_marked():
    [drug] = fallback.split_medicines(["Tab X 1-0-1 AC x 5d"])
    assert (drug["slots"], drug["food"], drug["days"], drug["flags"], drug["as_needed"]) == (None, None, None, [], False)
    assert drug["notes"] == fallback.BACKUP_READER_NOTE
    assert drug["confidence"] == {"name": 0.0, "slots": 0.0, "food": 0.0, "days": 0.0}


def test_no_medicine_lines_raises_no_medicines_found(monkeypatch):
    with pytest.raises(fallback.NoMedicinesFound):
        read(monkeypatch, ["Dr. A Kumar", "Clinic hours 9 to 5"])


def test_every_drug_is_fully_flagged_and_marked(monkeypatch):
    drugs, needs_review = read(monkeypatch, ["Tab Dolo 650 1-0-1 AC x 5d", "Cap Omez 20 mg HS x 7d"])
    for index in (0, 1):
        assert {f"drugs[{index}].{field}" for field in FIELDS} <= set(needs_review)
        assert drugs[index]["notes"].startswith(fallback.BACKUP_READER_NOTE)
    assert len(needs_review) == len(set(needs_review))


def test_the_parser_sets_the_schedule_not_the_splitter(monkeypatch):
    drugs, _ = read(monkeypatch, ["Tab X 1-0-1 AC x 5d"])
    assert drugs[0]["slots"] == {"morning": 1, "noon": 0, "night": 1}
    assert (drugs[0]["food"], drugs[0]["days"]) == ("before", 5)


def test_ocr_error_propagates_unchanged(monkeypatch):
    def broken(image):
        raise ocr.OcrError("The backup reader could not read the image.")

    monkeypatch.setattr(fallback.ocr, "read_lines", broken)
    with pytest.raises(ocr.OcrError):
        fallback.read_prescription(b"image")
