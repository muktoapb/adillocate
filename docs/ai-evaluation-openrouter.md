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

By the plan's decision rule the model does not pass, and the formula would keep setting every score.

**Mukto chose to use the model anyway** on 31 December 2026, after seeing this result. The reason given: there is not enough data. This is a deliberate exception to the rule, not a pass. The results above do not show that the model ranks requests better than the formula. The plan also asks Mohamed and Zeinab to accept any replacement of the formula, and that is not recorded yet.

The formula can be chosen again at any time under **Settings**.

The two reviewers agreed only weakly with each other (weighted kappa 0.18, see `ai-evaluation.md`), which makes every result measured against them uncertain. The instructions to the model and the ratings were not changed to improve this result.
