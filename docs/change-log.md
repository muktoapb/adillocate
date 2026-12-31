# Change log

## Against the proposal

The nine changes in section 19 of `plan.md` stand, except that change 9 is updated by the first item below.

## Against the plan

| Change | Why |
|---|---|
| Dokploy replaces the hand-managed VPS in section 9: no own HTTPS, registry or image versions | Mukto hosts on their own Dokploy, which handles domains, certificates and builds |
| Container names start with `adillocate-` | Dokploy apps can share a network, where `api` or `db` could reach another app |
| One `compose.yml` for hosting and `compose.dev.yml` for laptops; no `compose.prod.yml` | Dokploy uses the main file as it is |
| The reference number is given on submission, not when a draft is created | Deleted drafts would leave gaps in the numbers |
| Balanced takes the cheaper plan when two plans have the same total priority | The plan did not say which to choose |
| `GET /scenarios/{id}` returns every option from that run | The comparison screen always needs them together |
| New routes: `/scenarios/eligible` and `/requests/{id}/priority-history` | The scenario and priority screens need them |
| New table `login_failures`; `requests` also holds the current score, a version number and submission keys | Shared sign-in limits, stale-edit checks and protection against double sending |
| A language model from OpenRouter replaces the team's trained model as the second opinion (31 December 2026). Section 8 said there would be no language model | Mukto's decision, after the trained model missed its target. The formula still sets every score |
| The title and description of a request can be sent to that model. Section 8 kept descriptions out | Reading the words is what a language model adds. An administrator can turn this off in Settings, and only providers that do not collect data are used |
| New tables `ai_settings` and `ai_opinions`, new routes under `/admin/ai-settings` and `/ai-opinions` | The key and the opinions need a place |
| The machine-learning model cannot be activated in the app | No model has passed the decision rule. Replacing the formula would be a separate, deliberate change |
| Browser tests are in `frontend/e2e/` | They share the interface's installed packages |
