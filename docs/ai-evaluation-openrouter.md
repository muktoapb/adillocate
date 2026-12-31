# OpenRouter model evaluation

Model: `deepseek/deepseek-v4.1-flash-1214`, run on 31 December 2026 with `python -m ml.evaluate_openrouter`.

The 50 invented held-out cases, each asked twice. The title and description were sent. **The data is small and synthetic, so these results do not show how the model would do with real requests.**

## Result

Brackets show the 95% bootstrap range. The first round of answers is measured against the average of the two reviewers.

| Measure | Target | Formula | DeepSeek |
|---|---|---|---|
| Precision in the top 10 | 0.70 | 0.50 (0.20 to 0.80) | 0.50 (0.20 to 0.80) |
| Spearman rank correlation | 0.65 | 0.59 (0.38 to 0.75) | 0.60 (0.41 to 0.74) |

- Meets both targets: **no**, it misses both
- Beats the formula on both measures: **no**, precision is the same and the small difference in correlation is well inside the uncertainty
- Exactly the same score when asked twice: 36% of cases. The order stays similar: rank correlation between the two rounds is 0.94

## Decision

The model does not pass, so the formula keeps setting every score. The model stays as a second opinion only.

The two reviewers agreed only weakly with each other (weighted kappa 0.18, see `ai-evaluation.md`), which makes every result measured against them uncertain. The instructions to the model and the ratings were not changed to improve this result.
