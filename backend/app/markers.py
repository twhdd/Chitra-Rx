from .models import MarkerColour, MarkerShape


MARKERS = (
    (MarkerColour.BLUE, MarkerShape.CIRCLE),
    (MarkerColour.ORANGE, MarkerShape.SQUARE),
    (MarkerColour.BLACK, MarkerShape.TRIANGLE),
    (MarkerColour.YELLOW, MarkerShape.STAR),
    (MarkerColour.PINK, MarkerShape.DIAMOND),
)


def marker_for(index: int) -> tuple[MarkerColour, MarkerShape]:
    if not 0 <= index < len(MARKERS):
        raise ValueError("A plan supports at most five medicines.")
    return MARKERS[index]
