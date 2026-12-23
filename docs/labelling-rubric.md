# Rubric for rating cases

The experiment tests whether a trained model ranks requests more like people do than the formula does. This only works if the ratings come from **your own judgement**. Do not work out the formula score, do not use an AI tool to rate, and do not discuss cases with the other raters before everyone has finished.

## Your sheet

The sheets are in `backend/ml/labels/`. They open in Excel or Google Sheets; save them as CSV with the same name.

| File | Rater | Cases |
|---|---|---|
| `train_mohamed.csv` | Mohamed | T001 to T050 |
| `train_islam.csv` | Islam | T051 to T100 |
| `train_zeinab.csv` | Zeinab | T101 to T150 |
| `test_hussein.csv` | Hussein | H001 to H050 |
| `test_salauddin.csv` | Salauddin | H001 to H050, separately from Hussein |

Fill in only the last column, `rating_1_to_5`. Read each case and ask: **"If the budget were tight, how strongly would I want this funded?"**

| Rating | Meaning |
|---|---|
| 5 | Fund first. Waiting would harm people or leave a vulnerable community without something essential. |
| 4 | Fund if at all possible. A clear and serious need. |
| 3 | Worth funding, but it can wait for a later round. |
| 2 | Useful, but many other needs come first. |
| 1 | Do not fund now. Little effect, or not realistic to deliver. |

- Look at the whole case: how urgent it is, how many people it affects, how much the area needs help and whether it can be delivered.
- Use the full range from 1 to 5. Cost is left out on purpose.
- `need_index` runs from 0 to 100, where a higher number means more need. `urgency` and `feasibility` run from 1 to 5.

Zeinab keeps the two test sheets until training is finished. Mohamed does not see them before then.

## After all five sheets are filled in

```sh
cd backend && python -m ml.train
```

This writes `docs/ai-evaluation.md` and `ml/model.joblib`. Commit both and deploy. New scores then show the experimental result beside the formula. The command stops and names the sheet if a rating is missing.
