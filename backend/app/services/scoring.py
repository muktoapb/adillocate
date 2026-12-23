"""The priority formula. This module only calculates; it never approves or saves anything."""

import hashlib
import json
from dataclasses import dataclass
from decimal import Decimal

LEVELS = {1: 0, 2: 25, 3: 50, 4: 75, 5: 100}
PEOPLE_BANDS = [(2000, 100), (500, 80), (200, 60), (50, 40), (1, 20), (0, 0)]
FACTORS = ("urgency", "impact", "need", "feasibility")
NAMES = {"urgency": "Urgency", "impact": "Public impact", "need": "Area need", "feasibility": "Feasibility"}
INPUT_NAMES = {
    "urgency": "confirmed urgency", "people": "confirmed people affected",
    "need_index": "neighbourhood need index", "feasibility": "feasibility rating",
}


class MissingInputs(Exception):
    def __init__(self, names: list[str]):
        self.names = names
        super().__init__("Missing: " + ", ".join(names) + ".")


@dataclass(frozen=True)
class Result:
    score: Decimal
    factors: list[dict]
    input_hash: str


def people_to_value(people: int) -> int:
    return next(value for least, value in PEOPLE_BANDS if people >= least)


def calculate(inputs: dict, weights: dict[str, int]) -> Result:
    missing = [label for key, label in INPUT_NAMES.items() if inputs.get(key) is None]
    if missing:
        raise MissingInputs(missing)
    values = {
        "urgency": LEVELS[inputs["urgency"]],
        "impact": people_to_value(inputs["people"]),
        "need": inputs["need_index"],
        "feasibility": LEVELS[inputs["feasibility"]],
    }
    raw = {"urgency": inputs["urgency"], "impact": inputs["people"], "need": inputs["need_index"],
           "feasibility": inputs["feasibility"]}
    points = {f: Decimal(weights[f] * values[f]) / 100 for f in FACTORS}
    factors = [
        {"key": f, "name": NAMES[f], "input": raw[f], "value": values[f], "weight": weights[f],
         "points": f"{points[f]:.2f}"}
        for f in FACTORS
    ]
    canonical = json.dumps({"inputs": inputs, "weights": weights}, sort_keys=True, separators=(",", ":"))
    return Result(
        sum(points.values(), Decimal(0)).quantize(Decimal("0.01")),
        factors,
        hashlib.sha256(canonical.encode()).hexdigest(),
    )


def explain(score: Decimal, factors: list[dict]) -> str:
    top = max(factors, key=lambda f: Decimal(f["points"]))
    if Decimal(top["points"]) == 0:
        return "No factor added any points."
    return f"{top['name']} contributed the most ({top['points']} of {score:.2f} points)."
