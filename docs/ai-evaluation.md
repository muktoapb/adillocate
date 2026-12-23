# AI evaluation report

Model version: Random Forest 2026-12-23

150 training cases and 50 held-out cases. **The data is small and synthetic, so these results do not show how the model would do with real requests.**

## Agreement between the two reviewers

Weighted kappa 0.18; the same rating on 28% of cases.

This is low agreement: the two reviewers often wanted different requests funded. Any result measured against their average is therefore uncertain.

## Formula and model against the human ranking

Brackets show the 95% bootstrap range. Cases tied with the human tenth place count as correct.

| Measure | Target | Formula | Model |
|---|---|---|---|
| Precision in the top 10 | 0.70 | 0.50 (0.20 to 0.80) | 0.60 (0.30 to 0.90) |
| Spearman rank correlation | 0.65 | 0.59 (0.38 to 0.75) | 0.65 (0.41 to 0.82) |

## Stability

Average rank correlation after changing people by up to 10% and the need index by up to 3 points: formula 0.997, model 0.991.

## By neighbourhood

Average places ranked higher (+) or lower (-) than people ranked them.

| Neighbourhood | Cases | Formula | Model |
|---|---|---|---|
| Bandar Seri Adilan Pusat | 2 | -15.5 | -9.0 |
| Desa Embun Pagi | 4 | +2.0 | -2.0 |
| Desa Tasik Kristal | 6 | -4.7 | +4.8 |
| Kampung Bukit Mengkuang | 6 | -5.7 | +5.0 |
| Kampung Sungai Kenari | 8 | +6.1 | -4.1 |
| Kampung Teluk Jati | 6 | +7.5 | -7.5 |
| Pangsa Seri Adilan | 2 | -7.5 | -13.0 |
| Taman Aman Permata | 2 | -5.5 | +5.0 |
| Taman Bayu Lestari | 4 | +3.0 | +8.2 |
| Taman Cahaya Rimba | 2 | -18.5 | -16.0 |
| Taman Puncak Selasih | 3 | +3.0 | +1.7 |
| Taman Warisan Kota | 5 | +6.6 | +11.0 |

## Decision rule

- The model meets both targets: **no**
- The model beats the formula on both measures: **yes**
- The model gives repeatable results: **yes**

The formula stays in use. A model that does not win is still a valid result.
