# Test report

Measured on 23 December 2026 on a 4-core development machine, with the app running in the same containers used for hosting.

## Results

| Check | Result |
|---|---|
| Server tests on PostgreSQL | 82 of 82 pass (1 January 2027) |
| Browser tests in Chromium | 17 of 17 pass (1 January 2027) |
| Accessibility rules (axe, WCAG 2.2 A and AA) on every listed screen, at 375 px and 1360 px | No problems found |
| Backup, and restore into an empty database | Row counts and total cost match; the uploaded file came back |
| Restart of every container | The app returned with all its data |

## Plan's test cases

| Test | Where it is checked |
|---|---|
| TC-01 Representative cannot reach officer functions | `test_roles_are_enforced`, browser journey |
| TC-02 Unique reference and Submitted status | `test_submit_gets_unique_reference`, browser journey |
| TC-03 Bad cost, field or file refused | `test_bad_values_save_nothing`, `test_files`, browser journey |
| TC-04 Requests stay private | `test_requests_stay_private`, `test_files`, browser test |
| TC-05 Disallowed status change refused | `test_disallowed_status_changes` |
| TC-06 Same inputs, same score | `test_same_inputs_same_score` (formula). AI scores are saved once: `test_ai_sets_the_score_once` |
| TC-07 Override needs a reason | `test_overrides`, browser journey |
| TC-08 Never over budget | `test_random_budgets_never_exceed_limits` (300 random cases) |
| TC-09 Unvalidated request cannot be approved | `test_unvalidated_and_changed_requests_cannot_be_approved` |
| TC-10 Dashboard matches the filtered data | `test_dashboard_and_report_match` |
| TC-11 Report matches the records | `test_dashboard_and_report_match` |
| TC-12 Only administrators change reference data | `test_roles_are_enforced`, `test_reference_data_and_weights` |
| TC-13 Old scores remain | `test_old_scores_remain` |
| TC-14 No lost draft, no duplicate | `test_sending_twice_makes_one_request`, `recovery.spec.ts` |

Also checked: the proposal's worked example, the optimiser against every possible combination, two officers approving at once, a failure halfway through approval, stale edits, and that the database refuses to change history.

## Real OpenRouter model

Checked on 31 December 2026 with a real key: the model list, the wrong-key message, and 101 answers from `deepseek/deepseek-v4.1-flash-1214`, all in the right format. The automatic tests use a stand-in. The model missed both targets when compared with the team's ratings; see `docs/ai-evaluation-openrouter.md`.

## Speed

Users opened random pages with a pause of about one second between pages.

| Target | Data and users | 95% of answers within | Slowest | Server errors |
|---|---|---|---|---|
| 3 seconds | 500 requests, 20 users | 0.02 s | 0.09 s | 0 |
| 3 seconds | 10,000 requests, 200 users | 0.05 s | 0.35 s | 0 |
| 10 seconds | Balanced optimiser alone, 100 requests, 25 random cases | | 0.14 s | |

**Limits of this result:** the test traffic came from the same machine as the app, and it covered reading pages, not saving. The plan asks for the larger test on the real server with traffic from another computer. Run it there with:

```sh
DEMO_PASSWORD=... python backend/tests/load.py https://your-staging-domain 200 60
```

## Not checked yet

- Firefox, Edge and Safari.
- The installed app on a real phone, and its window on a Mac or Windows computer. Phone behaviour was checked in Chromium with a phone's size and touch.
- A person using a screen reader. Automatic rules find only some accessibility problems.
- Usability sessions (target: 80% of participants finish the three tasks unaided).
- Speed, restore and closed ports on the real server.
- An independent security review.
- Going back to an earlier version on the server.
