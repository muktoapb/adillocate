"""Inputs for the team's own model. It was tested in December 2026 and did not pass, so the app does not use it."""

CATEGORIES = ["Roads", "Drainage", "Public facilities", "Accessibility", "Community programmes"]


def features(urgency: int, people: int, need_index: int, feasibility: int, category: str) -> list[float]:
    # Cost is left out on purpose, as in the formula.
    return [urgency, people, need_index, feasibility, *(float(category == c) for c in CATEGORIES)]
