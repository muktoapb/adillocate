# Status

As of 1 January 2027.

## Finished

FR-1 to FR-14, all 12 screens, demo data, containers, backups, the machine-learning experiment, priority scores from an OpenRouter model with the formula as a fallback, the installable phone and desktop design in the Cards look, sorting on the lists, tests and these documents.

## Left to do, and who can do it

| Task | Who | How |
|---|---|---|
| Score the existing requests with the AI model | Mukto | **Priorities**, signed in as the officer |
| Accept the AI model in place of the formula, as section 8 of the plan asks | Mohamed and Zeinab | Record it in `docs/ai-evaluation-openrouter.md` |
| Look at the new design and say what to change | Mukto | `docs/screens/`, or the app itself |
| Try the installed app on a real iPhone and Android phone | Mukto | After Dokploy: phones install it only over HTTPS |
| Deploy on Dokploy with a domain | Mukto | `docs/deployment.md` |
| Copy backups outside the server | Mukto | Volume Backups in Dokploy |
| Usability test with at least five people | The team | Section 13 of `plan.md` |
| Speed test and restore on the real server | Salauddin or Islam | `docs/test-report.md`, `docs/deployment.md` |

## Release gate (section 16 of the plan)

| Condition | State |
|---|---|
| All release-critical journeys pass | Yes, in development |
| At least 95% of tests pass | Yes, 100% |
| No known critical or high security problem | None known; no independent review yet |
| Budget and eligibility rules tested with valid and invalid cases | Yes |
| AI evaluation report complete | Yes. Neither the trained model nor DeepSeek passed. Mukto chose DeepSeek anyway because there is not enough data (`docs/ai-evaluation.md`, `docs/ai-evaluation-openrouter.md`) |
| Deployment and restore demonstrated | **Partly: restore works in development; the real server is not set up** |
