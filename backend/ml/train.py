"""Train the experimental model and compare it with the formula.  python -m ml.train

Needs every sheet in ml/labels to be filled in by people. It stops if any rating is missing, because
a model trained on invented ratings would prove nothing.
"""

import csv
import sys
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
from scipy.stats import spearmanr
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import cohen_kappa_score
from sklearn.model_selection import GridSearchCV, KFold

from app.services import ml, scoring

HERE = Path(__file__).parent
SEED = 2026
WEIGHTS = {"urgency": 30, "impact": 25, "need": 25, "feasibility": 20}
TARGETS = {"precision_at_10": 0.70, "spearman": 0.65}
TRAIN = ["train_mohamed.csv", "train_islam.csv", "train_zeinab.csv"]
TEST = ["test_hussein.csv", "test_salauddin.csv"]


class LabelsMissing(Exception):
    pass


def read(folder: Path, name: str) -> list[dict]:
    path = folder / name
    if not path.exists():
        raise LabelsMissing(f"{name} does not exist. Run: python -m ml.generate_cases")
    with path.open(newline="", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    bad = [r["case_id"] for r in rows if r["rating_1_to_5"].strip() not in ("1", "2", "3", "4", "5")]
    if bad:
        raise LabelsMissing(f"{name}: {len(bad)} of {len(rows)} ratings are missing or not 1-5 (first: {bad[0]}).")
    for r in rows:
        for key in ("urgency", "people", "need_index", "feasibility"):
            r[key] = int(r[key])
        r["rating"] = int(r["rating_1_to_5"])
    return rows


def matrix(rows: list[dict]) -> np.ndarray:
    return np.array(
        [ml.features(r["urgency"], r["people"], r["need_index"], r["feasibility"], r["category"]) for r in rows]
    )


def formula(rows: list[dict]) -> np.ndarray:
    keys = ("urgency", "people", "need_index", "feasibility")
    return np.array([float(scoring.calculate({k: r[k] for k in keys}, WEIGHTS).score) for r in rows])


def precision_at_10(human: np.ndarray, predicted: np.ndarray) -> float:
    """Share of the predicted top 10 that people also rate at least as high as their own tenth case.

    Ratings from 1 to 5 tie often, so every case tied with the tenth counts as correct.
    """
    k = min(10, len(human))
    cut = np.sort(human)[-k]
    return float(np.mean(human[np.argsort(-predicted, kind="stable")[:k]] >= cut))


def rank_correlation(human: np.ndarray, predicted: np.ndarray) -> float:
    if np.ptp(human) == 0 or np.ptp(predicted) == 0:
        return 0.0
    return float(spearmanr(human, predicted).statistic)


MEASURES = {"precision_at_10": precision_at_10, "spearman": rank_correlation}


def measure(human: np.ndarray, predicted: np.ndarray) -> dict:
    rng = np.random.default_rng(SEED)
    samples = [rng.integers(0, len(human), len(human)) for _ in range(2000)]
    result = {}
    for name, f in MEASURES.items():
        spread = [f(human[s], predicted[s]) for s in samples]
        result[name] = (f(human, predicted), *np.percentile(spread, [2.5, 97.5]))
    return result


def fit(rows: list[dict]) -> GridSearchCV:
    search = GridSearchCV(
        RandomForestRegressor(random_state=SEED),
        {"n_estimators": [200], "max_depth": [3, 5, None], "min_samples_leaf": [1, 3, 5]},
        cv=KFold(5, shuffle=True, random_state=SEED), scoring="neg_mean_absolute_error",
    )
    return search.fit(matrix(rows), np.array([r["rating"] for r in rows]))


def stability(model, rows: list[dict]) -> dict:
    """Rank correlation between the ranking before and after small random input changes."""
    rng, result = np.random.default_rng(SEED), {"model": [], "formula": []}
    base = {"model": model.predict(matrix(rows)), "formula": formula(rows)}
    for _ in range(30):
        changed = [
            {**r, "people": max(0, round(r["people"] * rng.uniform(0.9, 1.1))),
             "need_index": int(np.clip(r["need_index"] + rng.integers(-3, 4), 0, 100))}
            for r in rows
        ]
        result["model"].append(rank_correlation(base["model"], model.predict(matrix(changed))))
        result["formula"].append(rank_correlation(base["formula"], formula(changed)))
    return {k: float(np.mean(v)) for k, v in result.items()}


def evaluate(folder: Path) -> tuple[dict, object]:
    training = [r for name in TRAIN for r in read(folder, name)]
    first, second = (sorted(read(folder, name), key=lambda r: r["case_id"]) for name in TEST)
    if [r["case_id"] for r in first] != [r["case_id"] for r in second]:
        raise LabelsMissing("The two held-out sheets do not contain the same cases.")
    a, b = (np.array([r["rating"] for r in rows]) for rows in (first, second))
    human = (a + b) / 2
    search = fit(training)
    model = search.best_estimator_
    again = fit(training).best_estimator_
    predicted, scores = model.predict(matrix(first)), formula(first)
    results = {"model": measure(human, predicted), "formula": measure(human, scores)}
    areas = {}
    ranks = {k: np.argsort(np.argsort(-v)) for k, v in (("human", human), ("model", predicted), ("formula", scores))}
    for area in sorted({r["neighbourhood"] for r in first}):
        at = [k for k, r in enumerate(first) if r["neighbourhood"] == area]
        areas[area] = {
            "cases": len(at),
            **{k: float(np.mean(ranks["human"][at] - ranks[k][at])) for k in ("model", "formula")},
        }
    checks = {
        "meets both targets": all(results["model"][m][0] >= t for m, t in TARGETS.items()),
        "beats the formula on both measures": all(
            results["model"][m][0] > results["formula"][m][0] for m in TARGETS
        ),
        "gives repeatable results": bool(np.array_equal(predicted, again.predict(matrix(first)))),
    }
    return {
        "training_cases": len(training), "test_cases": len(first), "results": results, "areas": areas,
        "agreement": float(cohen_kappa_score(a, b, weights="quadratic", labels=[1, 2, 3, 4, 5])),
        "exact_agreement": float(np.mean(a == b)), "parameters": search.best_params_,
        "stability": stability(model, first), "checks": checks,
    }, model


def report(e: dict, version: str) -> str:
    def cell(v):
        return f"{v[0]:.2f} ({v[1]:.2f} to {v[2]:.2f})"

    r, wins = e["results"], all(e["checks"].values())
    lines = [
        "# AI evaluation report", "", f"Model version: {version}", "",
        f"{e['training_cases']} training cases and {e['test_cases']} held-out cases. **The data is small and "
        "synthetic, so these results do not show how the model would do with real requests.**", "",
        "## Agreement between the two reviewers", "",
        f"Weighted kappa {e['agreement']:.2f}; the same rating on {e['exact_agreement']:.0%} of cases.", "",
        "## Formula and model against the human ranking", "",
        "Brackets show the 95% bootstrap range. Cases tied with the human tenth place count as correct.", "",
        "| Measure | Target | Formula | Model |", "|---|---|---|---|",
        f"| Precision in the top 10 | 0.70 | {cell(r['formula']['precision_at_10'])} | {cell(r['model']['precision_at_10'])} |",
        f"| Spearman rank correlation | 0.65 | {cell(r['formula']['spearman'])} | {cell(r['model']['spearman'])} |",
        "", "## Stability", "",
        "Average rank correlation after changing people by up to 10% and the need index by up to 3 points: "
        f"formula {e['stability']['formula']:.3f}, model {e['stability']['model']:.3f}.", "",
        "## By neighbourhood", "",
        "Average places ranked higher (+) or lower (-) than people ranked them.", "",
        "| Neighbourhood | Cases | Formula | Model |", "|---|---|---|---|",
        *(f"| {n} | {a['cases']} | {a['formula']:+.1f} | {a['model']:+.1f} |" for n, a in e["areas"].items()),
        "", "## Decision rule", "",
        *(f"- The model {name}: **{'yes' if ok else 'no'}**" for name, ok in e["checks"].items()), "",
        "The model passes the measured checks. Mohamed and Zeinab must still accept it before it could replace the formula."
        if wins else "The formula stays in use. A model that does not win is still a valid result.",
    ]
    return "\n".join(lines) + "\n"


def main() -> None:
    try:
        evaluation, model = evaluate(HERE / "labels")
    except LabelsMissing as problem:
        sys.exit(f"Not ready to train. {problem}")
    import joblib

    version = f"Random Forest {datetime.now(UTC):%Y-%m-%d}"
    joblib.dump({"model": model, "version": version}, HERE / "model.joblib")
    out = HERE.parent.parent / "docs" / "ai-evaluation.md"
    out.write_text(report(evaluation, version), encoding="utf-8")
    print(f"Saved ml/model.joblib and {out}")


if __name__ == "__main__":
    main()
