"""Create the synthetic cases and the blank label sheets.  python -m ml.generate_cases

The sheets never contain the formula score. Existing sheets are not overwritten, so labels are safe.
"""

import csv
import random
from pathlib import Path

from app.services.ml import CATEGORIES
from seed.content import NEIGHBOURHOODS, TEMPLATES, PLACES

HERE = Path(__file__).parent
FIELDS = ["case_id", "title", "description", "category", "neighbourhood", "urgency", "people", "need_index", "feasibility"]
SHEETS = {
    "train_mohamed.csv": ("T", 0, 50), "train_islam.csv": ("T", 50, 100), "train_zeinab.csv": ("T", 100, 150),
    "test_hussein.csv": ("H", 0, 50), "test_salauddin.csv": ("H", 0, 50),
}


def cases(prefix: str, count: int, seed: int) -> list[dict]:
    rng, rows = random.Random(seed), []
    for n in range(count):
        category = CATEGORIES[n % 5]
        title, description, urgency, _, people = rng.choice(TEMPLATES[category])
        area, need, _ = rng.choice(NEIGHBOURHOODS)
        rows.append(dict(
            case_id=f"{prefix}{n + 1:03d}", title=title.format(p=rng.choice(PLACES)), description=description,
            category=category, neighbourhood=area, urgency=rng.randint(max(1, urgency[0] - 1), urgency[1]),
            people=rng.randint(*people), need_index=need, feasibility=rng.randint(1, 5),
        ))
    return rows


def write(path: Path, fields: list[str], rows: list[dict]) -> None:
    with path.open("w", newline="", encoding="utf-8") as f:
        out = csv.DictWriter(f, fields)
        out.writeheader()
        out.writerows(rows)


def main() -> None:
    sets = {"T": cases("T", 150, 11), "H": cases("H", 50, 12)}
    write(HERE / "data" / "training_cases.csv", FIELDS, sets["T"])
    write(HERE / "data" / "heldout_cases.csv", FIELDS, sets["H"])
    for name, (kind, start, stop) in SHEETS.items():
        path = HERE / "labels" / name
        if path.exists():
            print(f"Kept {name}: it already exists.")
            continue
        write(path, [*FIELDS, "rating_1_to_5"], [{**r, "rating_1_to_5": ""} for r in sets[kind][start:stop]])
        print(f"Wrote {name}")


if __name__ == "__main__":
    main()
