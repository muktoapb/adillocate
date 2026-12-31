"""Checks that the training code works. The ratings here are made up for the test and prove nothing else."""

import csv
import random
from pathlib import Path
from unittest.mock import patch

import numpy as np
import pytest

from app.services import ai
from ml import evaluate_openrouter, train

LABELS = Path(train.__file__).parent / "labels"


def test_blank_sheets_are_refused(tmp_path):
    for name in train.TRAIN + train.TEST:
        with (LABELS / name).open(encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        assert "score" not in " ".join(rows[0]).lower()
        with (tmp_path / name).open("w", newline="", encoding="utf-8") as f:
            out = csv.DictWriter(f, rows[0])
            out.writeheader()
            out.writerows([r | {"rating_1_to_5": ""} for r in rows])
    with pytest.raises(train.LabelsMissing):
        train.evaluate(tmp_path)


def test_pipeline_runs_and_is_repeatable(tmp_path):
    rng = random.Random(4)
    for name in train.TRAIN + train.TEST:
        with (LABELS / name).open(encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        for r in rows:
            guess = (int(r["urgency"]) + int(r["need_index"]) / 20 + rng.uniform(-1, 1)) / 2
            r["rating_1_to_5"] = min(5, max(1, round(guess)))
        with (tmp_path / name).open("w", newline="", encoding="utf-8") as f:
            out = csv.DictWriter(f, rows[0])
            out.writeheader()
            out.writerows(rows)
    result, _ = train.evaluate(tmp_path)
    assert result["training_cases"] == 150 and result["test_cases"] == 50
    assert result["checks"]["gives repeatable results"]
    text = train.report(result, "test")
    assert "small and synthetic" in text and "Weighted kappa" in text


def test_language_model_report():
    rows = train.read(LABELS, train.TEST[0])
    human = np.array([float(r["rating"]) for r in rows])
    with patch.object(evaluate_openrouter.ai, "ask", lambda _, c: ai.Answer(score=c.urgency * 20, reason="x")):
        text = evaluate_openrouter.report(ai.Connection("k", "a/b", True), rows, human)
    assert "| Spearman rank correlation | 0.65 |" in text and "100% of cases" in text
