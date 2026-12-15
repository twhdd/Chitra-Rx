import pytest

from app.shorthand import normalise

# sig_text, (morning, noon, night), food, days, review, flags
CASES = [
    ("1-0-1 AC x 1/12", (1, 0, 1), "before", 30, [], []),
    ("BD PC x 5 days", (1, 0, 1), "after", 5, [], []),
    ("TDS x 1/52", (1, 1, 1), "any", 7, [], []),
    ("OD x 10/7", (1, 0, 0), "any", 10, ["slots"], []),
    ("HS x 5d", (0, 0, 1), "any", 5, [], []),
    ("2 tab BD for 2 weeks", (2, 0, 2), "any", 14, [], []),
    ("1/2 tab BD x 5 days", (0.5, 0, 0.5), "any", 5, ["slots"], []),
    ("QID x 5/7", (0, 0, 0), "any", 5, ["slots"], ["qid"]),
    ("SOS", (0, 0, 0), "any", None, ["slots"], ["sos"]),
    ("Stat", (0, 0, 0), "any", None, ["slots", "days"], ["stat"]),
    ("1-0-1", (1, 0, 1), "any", None, ["days"], []),
    ("1-0-1 x 1/2", (1, 0, 1), "any", None, ["days"], []),
    ("5-0-0 x 3 days", (0, 0, 0), "any", 3, ["slots"], []),
    ("1-0-0-1 x 3 days", (0, 0, 0), "any", 3, ["slots"], []),
    ("XYZ x 3 days", (0, 0, 0), "any", 3, ["slots"], []),
    ("", (0, 0, 0), "any", None, ["slots", "days"], []),
    ("QD x 5 days", (1, 0, 0), "any", 5, ["slots"], []),
    ("BID x 5 days", (1, 0, 1), "any", 5, [], []),
    ("TID x 5 days", (1, 1, 1), "any", 5, [], []),
    ("0-0-1 before food x 5 days", (0, 0, 1), "before", 5, [], []),
    ("Bd After Food X 5 Days", (1, 0, 1), "after", 5, [], []),
    ("BD TDS x 5 days", (0, 0, 0), "any", 5, ["slots"], []),
]


@pytest.mark.parametrize("sig, slots, food, days, review, flags", CASES)
def test_normalise(sig, slots, food, days, review, flags):
    parsed, to_review = normalise({"sig_text": sig})

    morning, noon, night = slots
    assert parsed["slots"] == {"morning": morning, "noon": noon, "night": night}
    assert parsed["food"] == food
    assert parsed["days"] == days
    assert parsed["as_needed"] == ("sos" in flags)
    assert parsed["flags"] == flags
    assert sorted(to_review) == sorted(review)
