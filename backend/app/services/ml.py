"""The experimental model. The app works the same when no model file exists."""

import logging
from decimal import Decimal
from functools import lru_cache
from pathlib import Path

from app.config import settings

log = logging.getLogger("adillocate")
CATEGORIES = ["Roads", "Drainage", "Public facilities", "Accessibility", "Community programmes"]


def features(urgency: int, people: int, need_index: int, feasibility: int, category: str) -> list[float]:
    # Cost is left out on purpose, as in the formula.
    return [urgency, people, need_index, feasibility, *(float(category == c) for c in CATEGORIES)]


@lru_cache(maxsize=1)
def _load() -> dict | None:
    file = Path(settings.ml_model_path)
    if not file.exists():
        return None
    try:
        import joblib

        return joblib.load(file)
    except Exception:
        log.exception("The experimental model could not be loaded; continuing without it")
        return None


def available() -> bool:
    return _load() is not None


def predict(inputs: dict, category: str) -> tuple[Decimal, str] | None:
    """The model's 1-5 rating shown on the same 0-100 scale as the formula, with its version."""
    model = _load()
    if model is None:
        return None
    row = features(inputs["urgency"], inputs["people"], inputs["need_index"], inputs["feasibility"], category)
    rating = float(model["model"].predict([row])[0])
    return Decimal(str((min(max(rating, 1), 5) - 1) * 25)).quantize(Decimal("0.01")), model["version"]
