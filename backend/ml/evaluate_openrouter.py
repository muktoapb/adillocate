"""Compare the language model chosen in Settings with the team's held-out ratings.

    python -m ml.evaluate_openrouter

Uses the saved key. Asks about the 50 invented held-out cases twice, so 100 small paid questions, and prints a
report. The same measures and targets as the team's own model, so the results can be compared.
"""

import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from app.db import SessionLocal
from app.errors import AppError
from app.services import ai
from ml.train import HERE, TARGETS, TEST, formula, measure, rank_correlation, read


def report(connection: ai.Connection, rows: list[dict], human: np.ndarray) -> str:
    keys = ("urgency", "people", "need_index", "feasibility", "category", "title", "description")
    cases = [ai.Case(**{k: r[k] for k in keys}) for r in rows]
    with ThreadPoolExecutor(5) as pool:
        first, second = (
            np.array([a.score for a in pool.map(lambda c: ai.ask(connection, c), cases)], dtype=float) for _ in range(2)
        )
    model, base = measure(human, first), measure(human, formula(rows))

    def cell(v):
        return f"{v[0]:.2f} ({v[1]:.2f} to {v[2]:.2f})"

    names = {"precision_at_10": "Precision in the top 10", "spearman": "Spearman rank correlation"}
    return "\n".join([
        f"# {connection.model}", "",
        f"{len(rows)} invented held-out cases. Title and description sent: {'yes' if connection.send_text else 'no'}.", "",
        "| Measure | Target | Formula | Model |", "|---|---|---|---|",
        *(f"| {names[m]} | {t:.2f} | {cell(base[m])} | {cell(model[m])} |" for m, t in TARGETS.items()), "",
        f"- Meets both targets: {'yes' if all(model[m][0] >= t for m, t in TARGETS.items()) else 'no'}",
        f"- Beats the formula on both measures: {'yes' if all(model[m][0] > base[m][0] for m in TARGETS) else 'no'}",
        f"- Same answer when asked twice: {np.mean(first == second):.0%} of cases; "
        f"rank correlation between the two rounds {rank_correlation(first, second):.2f}",
    ])


def main() -> None:
    a, b = (sorted(read(HERE / "labels", name), key=lambda r: r["case_id"]) for name in TEST)
    human = np.array([(x["rating"] + y["rating"]) / 2 for x, y in zip(a, b, strict=True)])
    try:
        with SessionLocal() as db:
            connection = ai.connect(db)
        print(report(connection, a, human))
    except AppError as problem:
        sys.exit(problem.message)


if __name__ == "__main__":
    main()
