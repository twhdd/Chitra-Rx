"""The OCR wrapper with the engine replaced. No OCR package or model needed."""
import io

import pytest
from PIL import Image

from app import ocr


def png(width=40, height=20):
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), "white").save(buffer, format="PNG")
    return buffer.getvalue()


def use_engine(monkeypatch, engine):
    monkeypatch.setattr(ocr, "_engine", lambda: engine)


def box(top):
    return [[0, top], [10, top], [10, top + 5], [0, top + 5]]


def test_lines_come_back_top_to_bottom_and_low_scores_are_dropped(monkeypatch):
    items = [(box(50), "second", 0.9), (box(10), "first", 0.95), (box(30), "noise", 0.2)]
    use_engine(monkeypatch, lambda data: items)
    assert ocr.read_lines(png()) == ["first", "second"]


def test_large_image_is_downscaled_before_ocr(monkeypatch):
    seen = []

    def engine(data):
        seen.append(Image.open(io.BytesIO(data)).size)
        return []

    use_engine(monkeypatch, engine)
    ocr.read_lines(png(5000, 3000))
    assert len(seen) == 1 and max(seen[0]) <= ocr.MAX_SIDE


def test_engine_failure_becomes_ocr_error_without_text(monkeypatch):
    def engine(data):
        raise RuntimeError("Tab Dolo secret")

    use_engine(monkeypatch, engine)
    with pytest.raises(ocr.OcrError) as error:
        ocr.read_lines(png())
    assert "secret" not in str(error.value)


def test_undecodable_bytes_are_an_ocr_error(monkeypatch):
    use_engine(monkeypatch, lambda data: [])
    with pytest.raises(ocr.OcrError):
        ocr.read_lines(b"not an image")


@pytest.mark.parametrize("empty", [None, []])
def test_empty_result_is_an_empty_list(monkeypatch, empty):
    use_engine(monkeypatch, lambda data: empty)
    assert ocr.read_lines(png()) == []
