# Status

As of 31 December 2026.

## Finished

FR-1 to FR-14, all 12 screens, demo data, containers, backups, the machine-learning experiment, a second opinion from an OpenRouter model, tests and these documents.

## Left to do, and who can do it

| Task | Who | How |
|---|---|---|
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
| AI evaluation report complete | Yes. Neither the trained model nor DeepSeek passed, so the formula stays (`docs/ai-evaluation.md`, `docs/ai-evaluation-openrouter.md`) |
| Deployment and restore demonstrated | **Partly: restore works in development; the real server is not set up** |
