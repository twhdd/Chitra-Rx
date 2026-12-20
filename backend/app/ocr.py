"""Backup reader: reads the text on a prescription photo locally with RapidOCR.

Nothing leaves the machine. Errors never carry prescription text or image bytes.
"""
import io
import logging
from functools import lru_cache

from PIL import Image

MAX_SIDE = 2000  # longest side in pixels; a 10 MiB phone photo is much larger and OCR time grows with size
MIN_SCORE = 0.5  # a line the engine is less sure of than this is dropped, not guessed at

logger = logging.getLogger(__name__)


class OcrError(Exception):
    """The backup reader could not read the image. The message never contains prescription text."""


@lru_cache(maxsize=1)
def _engine():
    """A callable: PNG bytes in, a list of (box, text, score) out. Built once; tests replace it."""
    from rapidocr import RapidOCR

    logging.getLogger("RapidOCR").setLevel(logging.WARNING)
    reader = RapidOCR()

    def run(png_bytes: bytes):
        result = reader(png_bytes)
        if result.txts is None:
            return []
        return list(zip(result.boxes, result.txts, result.scores))

    return run


def _prepare(image_bytes: bytes) -> bytes:
    with Image.open(io.BytesIO(image_bytes)) as image:
        image = image.convert("RGB")
        image.thumbnail((MAX_SIDE, MAX_SIDE))
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        return buffer.getvalue()


def read_lines(image_bytes: bytes) -> list[str]:
    """Text lines top to bottom, keeping only those the engine is reasonably sure of."""
    try:
        items = _engine()(_prepare(image_bytes)) or []
        confident = [(box, text) for box, text, score in items if score >= MIN_SCORE]
        confident.sort(key=lambda item: min(point[1] for point in item[0]))
        return [text for _, text in confident]
    except Exception as error:  # decode, model load or inference: all become one generic error
        logger.warning("Backup reader failed (%s).", type(error).__name__)
        raise OcrError("The backup reader could not read the image.") from None
