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
| The machine-learning model cannot be activated in the app | No model has passed the decision rule. Replacing the formula would be a separate, deliberate change |
| Browser tests are in `frontend/e2e/` | They share the interface's installed packages |
