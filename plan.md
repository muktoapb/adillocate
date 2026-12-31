# Adillocate: build plan

**AI Community Resource Allocation System**

**Status:** built on 23 December 2026. See `docs/status.md` for what is left, and `docs/change-log.md` for differences from this plan
**Date:** 23 December 2026
**Source:** the group's Software Project Proposal, plus the gap fixes agreed afterwards
**Team:** Mohamed Boumlak, Islam Mahidul, Zeinab Habib Hassan, Hussein Shafeeq, Salauddin Bokhari

**How to read this file.** Items marked **[P]** come from the proposal. Items marked **[D]** are design decisions added here because the proposal left them open. Any [D] item can be changed before the phase that builds it.

## Contents

1. [What we are building](#1-what-we-are-building)
2. [Scope](#2-scope)
3. [Decisions that close the proposal's gaps](#3-decisions-that-close-the-proposals-gaps)
4. [Roles and permissions](#4-roles-and-permissions)
5. [Request lifecycle](#5-request-lifecycle)
6. [Priority scoring](#6-priority-scoring)
7. [Budget scenarios](#7-budget-scenarios)
8. [Machine-learning experiment](#8-machine-learning-experiment)
9. [Technology and architecture](#9-technology-and-architecture)
10. [Database](#10-database)
11. [API](#11-api)
12. [Screens](#12-screens)
13. [Security, privacy and quality rules](#13-security-privacy-and-quality-rules)
14. [Demo data](#14-demo-data)
15. [Build phases](#15-build-phases)
16. [Testing and release gate](#16-testing-and-release-gate)
17. [Demo script](#17-demo-script)
18. [Risks](#18-risks)
19. [Changes to record against the proposal](#19-changes-to-record-against-the-proposal)
20. [Decisions still needed](#20-decisions-still-needed)

---

## 1. What we are building

A web app that helps a municipality decide which community requests to fund when the budget cannot cover them all.

1. Community representatives submit requests, such as drainage repairs or street lights.
2. Officers check each request.
3. The system scores each request and shows how the score was reached.
4. Officers compare ways of spending a fixed budget.
5. An officer approves one option, and the system records who decided what, when and why.

**The rule that shapes everything: the system recommends and a person decides.** No score or scenario ever funds a request by itself.

**Finished means** a high-fidelity prototype that really works: real login, real database, real scoring and real budget calculations. It is not a set of linked pictures. It uses synthetic data for one fictional municipality.

---

## 2. Scope

### Release-critical [P]

| ID | Feature |
|---|---|
| FR-1 | Login and role-based permissions |
| FR-2 | Create a request and receive a unique reference number |
| FR-3 | Validation and file attachments |
| FR-4 | Request tracking, search and filters |
| FR-5 | Officer review, clarification and status changes |
| FR-6 | Priority score with version, input snapshot and explanation |
| FR-7 | Priority override with a required reason |
| FR-8 | At least two budget policies compared on the same requests |
| FR-9 | Explicit officer approval |
| FR-13 | Audit history |
| NFR-2, 5, 7 | Security, data integrity and explainability |

### Also required, built after the critical path [P]

| ID | Feature |
|---|---|
| FR-10 | Dashboard by neighbourhood and category |
| FR-11 | Report to export or print |
| FR-12 | Administration of users, areas, categories and criteria |
| FR-14 | Clear errors and draft recovery |

FR-14 is built into each screen from the start, because adding draft recovery later means reworking the form.

### Not included [P]

Live council systems, payment of funds, legal approval, emergency alerts, IoT feeds, native mobile apps, forecasting, satellite imagery and unrestricted public deployment.

A map is optional and is considered only after the release gate is met.

---

## 3. Decisions that close the proposal's gaps

| # | Gap | Decision [D] |
|---|---|---|
| 1 | Feasibility and area need have no source | The officer rates feasibility from 1 to 5 during review. The administrator sets a need index from 0 to 100 for each neighbourhood. |
| 2 | "Urgent-first" is undefined | Fund in order of urgency, skipping anything that no longer fits. "Balanced" uses the optimiser plus a limit per area. See section 7. |
| 3 | A model trained on formula scores only copies the formula | Labels come from people using a written rubric, without seeing the formula score. See section 8. |
| 4 | Early rejection is on a screen but not in the lifecycle | Add In review → Rejected, with a required reason. |
| 5 | Unfunded requests have no stated outcome | They become Deferred when a scenario is approved, and an officer can return them to a later round. |
| 6 | Database and API lists are incomplete | Add attachments, clarifications, overrides, categories, sessions, criteria, drafts and admin functions. See sections 10 and 11. |
| 7 | Account creation is not explained | The administrator creates accounts. There is no public sign-up. Demo accounts are ready to use. |

---

## 4. Roles and permissions

| Action | Representative | Officer | Administrator |
|---|:---:|:---:|:---:|
| Create, edit and submit own drafts | Yes | No | No |
| View requests | Own only | All submitted | No |
| Reply to a clarification | Own only | No | No |
| Review, validate, reject | No | Yes | No |
| Run scoring and override a priority | No | Yes | No |
| Create and compare scenarios | No | Yes | No |
| Approve a scenario | No | Yes | No |
| View dashboard and export reports | No | Yes | No |
| Manage users and reference data | No | No | Yes |
| Change criteria weights or active model | No | No | Yes |

- Permissions are enforced on the server. Hiding a button is never the only protection.
- Administrators cannot approve funding, so control of the scoring settings stays separate from control of the money.
- The officer who reviewed a request may also approve a scenario containing it. The proposal does not require two different people.

---

## 5. Request lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted: representative submits
    Submitted --> InReview: officer starts review
    InReview --> Clarification: officer asks a question
    Clarification --> Submitted: representative replies
    InReview --> Validated: officer validates
    InReview --> Rejected: officer rejects, reason required
    Validated --> DecisionPending: scored
    DecisionPending --> Validated: recommendation rejected
    DecisionPending --> InReview: officer reopens, reason required
    DecisionPending --> Approved: selected in the approved scenario
    DecisionPending --> Deferred: not selected
    DecisionPending --> Rejected: declined at approval, reason required
    Deferred --> DecisionPending: returned to a later round
```

Any transition not shown is refused by the API, and the request stays as it was.

**Rules**

- To validate, the officer must confirm the urgency, cost, affected population and feasibility.
- The representative's original values are kept beside the officer's confirmed values.
- Only **Decision pending** requests with a usable priority can enter a scenario.
- Reopening a request makes its current score out of date. It must be validated and scored again.
- Only drafts can be deleted. Everything after submission is kept.
- Approved and Rejected are final.

---

## 6. Priority scoring

### Formula [P]

```
Score = 0.30 × Urgency + 0.25 × Impact + 0.25 × Area need + 0.20 × Feasibility
```

Each factor is converted to 0–100, so the score is also 0–100. Cost is left out on purpose: it is handled by the budget, not treated as a sign of importance.

### Converting inputs to 0–100 [D]

| Factor | Input | Conversion |
|---|---|---|
| Urgency | Officer-confirmed level, 1–5 | 1→0, 2→25, 3→50, 4→75, 5→100 |
| Impact | Officer-confirmed people affected | 0→0, 1–49→20, 50–199→40, 200–499→60, 500–1,999→80, 2,000+→100 |
| Area need | Neighbourhood need index | Used directly, 0–100 |
| Feasibility | Officer rating, 1–5 | 1→0, 2→25, 3→50, 4→75, 5→100 |

Fixed bands are used so that adding a new request never changes the score of an existing one.

### Worked example

These inputs reproduce the three scores printed in the proposal, so they become a permanent automated test.

| Request | Urgency | People | Area need | Feasibility | Calculation | Score |
|---|---|---|---|---|---|---|
| R-101 Drainage | 5 → 100 | 900 → 80 | 62 | 4 → 75 | 30 + 20 + 15.5 + 15 | **80.50** |
| R-102 Playground | 3 → 50 | 600 → 80 | 46 | 4 → 75 | 15 + 20 + 11.5 + 15 | **61.50** |
| R-103 Street lights | 4 → 75 | 300 → 60 | 45 | 5 → 100 | 22.5 + 15 + 11.25 + 20 | **68.75** |

### What the officer sees

- The score and the points contributed by each factor, which add up to the score.
- The scoring version and the time it was run.
- A plain sentence, for example: "Urgency contributed the most (30 of 80.5 points)."
- No claim that a factor *caused* an outcome.

### Officer choices

| Choice | Effect | Reason |
|---|---|---|
| No action | The system score is used | Not needed |
| Retain | The system score is used and the officer's agreement is recorded | Required |
| Adjust | The officer's value (0–100) is used and the original is kept | Required |
| Reject | The request returns to Validated and stays out of scenarios until scored again | Required |

### Versioning

- Every score stores its inputs, a hash of those inputs and the scoring version.
- Scoring again adds a new record. Old scores are never overwritten.
- Changing the weights creates a new version. The weights must total 100%.
- If a required input is missing, the system names it and does not guess.

---

## 7. Budget scenarios

The officer enters a budget and chooses policies. Each policy runs on the same set of eligible requests.

### Policy A: Urgent-first [D]

1. Sort by urgency, highest first.
2. Break ties by higher priority, then lower cost, then reference number.
3. Go down the list and fund each request that still fits.
4. Skip any request that does not fit and carry on.

### Policy B: Balanced [P, with the area rule set in D]

Choose the set of requests with the highest total priority, where:

- total cost is no more than the budget; and
- no neighbourhood receives more than a set share of the budget (default 40%, adjustable by the officer).

A request that costs more than the area limit can never be selected, so the screen names each one and explains why. Setting the limit to 100% gives the proposal's basic optimisation with no area rule.

### Rules for both

- Every total is checked again in exact whole sen after the calculation, before anything is saved.
- If nothing fits, the system says so and does not show an invalid plan.
- The same inputs always give the same result.
- Each run is saved as a new, unchangeable draft with its budget, policy, costs, scores and versions.

### Comparison view

Side by side: selected requests, total cost, unspent balance, total priority, number of requests funded and share per neighbourhood. Requests chosen by only one policy are highlighted.

**Check case:** with RM 180,000 and the three example requests, both policies (balanced at a 100% area limit) select R-101 and R-103, costing RM 180,000 with a total priority of 149.25.

### Approval

1. The officer opens the confirmation screen, which lists what will be approved and deferred.
2. The officer may mark an unselected request as Rejected, with a reason.
3. The officer enters a reason for the decision and confirms.
4. The server checks that every request is still eligible and that no cost or score has changed. If anything has changed, approval stops and the officer is asked to run the scenario again.
5. All decisions, status changes and audit events are saved together, or none are.

This also prevents two officers from funding the same request through different scenarios.

---

## 8. Machine-learning experiment

**The app never depends on this working.** The formula produces the live scores. The ML result appears beside it, labelled **Experimental**.

> **Changed on 31 December 2026:** the trained model did not pass, and Mukto chose a ready-made language model from OpenRouter to set the scores instead. That model did not pass the decision rule below either. The formula can be chosen again in Settings. See `docs/change-log.md`. The rest of this section describes the original experiment.

There is no chatbot or language model in this system. "AI" here means the scoring, the trained model and the optimiser.

### Data and labels [D]

| Set | Size | Labelled by | Use |
|---|---|---|---|
| Training and validation | 150 synthetic requests | Mohamed, Islam and Zeinab, 50 each | Train and tune |
| Held-out test | 50 synthetic requests | Hussein and Salauddin, each labelling all 50 independently | Final comparison only |

- Labellers score each request from 1 to 5 using a one-page rubric and **do not see the formula score**.
- Zeinab controls the held-out labels, as the proposal requires. Mohamed does not tune against them.
- Agreement between the two test reviewers is reported before any model result.
- The number of cases is a starting point. The report must state that it is small and synthetic.

### Model

- Random Forest from scikit-learn, with fixed random seeds.
- Inputs: urgency, people affected, area need, feasibility and category.
- Cost is excluded, for the same reason as in the formula.
- Descriptions are not used, to avoid inferring personal traits.

### Evaluation

| Measure | Provisional target [P] |
|---|---|
| Precision in the top 10 | at least 0.70 |
| Spearman rank correlation | at least 0.65 |

Both the formula and the model are measured against the human ranking, with uncertainty ranges. The report also covers results by neighbourhood and how stable the ranking is when inputs change slightly.

### Decision rule [D]

The model can replace the formula only if it meets both targets, beats the formula on both measures, gives repeatable results and is accepted by Mohamed and Zeinab. Otherwise the formula stays and the experiment is reported honestly. **A model that does not win is still a valid result.**

---

## 9. Technology and architecture

| Part | Choice | Why |
|---|---|---|
| Interface | React, TypeScript, Vite | In the proposal; suits a polished, responsive interface |
| Server | Python, FastAPI | In the proposal; creates API documentation automatically |
| Database access | SQLAlchemy, with Alembic migrations | Controlled, repeatable database changes |
| Database | PostgreSQL only | In the proposal; handles many people reading and saving at once |
| Machine learning | scikit-learn | In the proposal |
| Optimiser | SciPy's integer optimiser | Finds the best selection; already installed with scikit-learn |
| Tests | pytest and Playwright | Server rules and full browser journeys |
| Automation | GitHub Actions | Runs the tests on every change |
| Hosting | Docker Compose on one VPS | The whole app runs as containers and can be rebuilt on another server |
| Web entry point | Caddy | Serves the interface, passes API calls to the server and renews HTTPS certificates automatically |

```mermaid
flowchart TD
    A[Browser: representative, officer, administrator] -->|HTTPS| W[Caddy: interface and HTTPS]
    W -->|/api| B[FastAPI server: login, rules, audit]
    B --> C[(PostgreSQL)]
    B --> D[Scoring]
    B --> E[Scenarios]
    B --> F[Private file storage]
    D --> G[Saved model versions]
```

Scoring and scenario code cannot approve anything. They return results, and only the approval action saves a decision.

### Built for many users [D]

| Need | How it is handled |
|---|---|
| Many people using the app at once | Several server processes run together inside the API container, because sessions are kept in PostgreSQL and not in one server's memory |
| Many database connections | A shared, limited pool of connections |
| Long lists | Search, filtering and paging happen in the database; the browser never loads every request |
| Fast search | Indexes on status, area, category, date, submitter and reference number |
| Two people changing the same request | The second person is told it has changed and sees the latest version, so nothing is silently overwritten |
| Two officers approving at once | The affected requests are locked during approval, so none can be funded twice |
| Large scenario runs | The optimiser has a 10-second limit; if it is reached, the officer is asked to narrow the selection and no partial result is saved |
| Uploaded files | A Docker volume shared by all server processes on the VPS |

Extra services such as caches, message queues or microservices are left out. They would add work without being needed at the size tested in section 13.

### Folder structure

```
adillocate/
├── README.md
├── plan.md                     this file
├── design.md                   design guidelines
├── compose.yml                 all containers
├── compose.dev.yml             laptop settings
├── compose.prod.yml            VPS settings
├── .env.example                list of settings, with no real passwords
├── deploy/                     Caddy settings; deploy, backup and restore scripts
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── models/             database tables
│   │   ├── routes/             API endpoints
│   │   ├── services/           lifecycle, scoring, scenarios, audit
│   │   └── security/           login, sessions, permissions
│   ├── migrations/
│   ├── seed/                   demo data
│   ├── ml/                     training, evaluation, saved models
│   └── tests/
├── frontend/
│   └── src/
│       ├── pages/              the 12 screens
│       ├── components/         shared interface parts
│       ├── api/
│       └── styles/             colours, type and spacing
├── e2e/                        browser tests
└── docs/                       user guide, API, test and AI reports
```

The same containers run on a laptop for development and as a backup for the presentation. The laptop needs Docker installed, and the first start must be done beforehand because it downloads files.

### Hosting on the VPS [D]

**Containers**

| Container | Job | Reachable from the internet? |
|---|---|:---:|
| `web` | Caddy: HTTPS, the interface, and passing `/api` calls to the server | Yes, ports 80 and 443 only |
| `api` | FastAPI with several server processes | No |
| `db` | PostgreSQL | No |
| `migrate` | Updates the database structure, then stops | No |
| `backup` | Nightly database and file backup | No |

**Data that must survive a restart** is kept in Docker volumes: the database, uploaded files and HTTPS certificates. Replacing a container never deletes it.

**Two separate environments**, as the proposal requires:

| Environment | Example address | Use |
|---|---|---|
| Staging | `staging.adillocate.example` | Testing new versions; may be reset at any time |
| Demo | `app.adillocate.example` | The stable version that is presented |

They have separate databases, files and passwords, and share one Caddy container. Staging can be switched off to free memory.

**Server size:** start with about 2 CPU cores, 4 GB of memory and 40 GB of disk. The 200-user test may need about 4 cores and 8 GB. These are starting estimates, to be corrected by the speed test. ML training runs on a team laptop, and only the finished model is sent to the VPS.

**Releasing a new version**

1. GitHub Actions runs the tests and builds the containers.
2. The containers are stored in a private registry with a version number.
3. The VPS downloads that version to staging, and Salauddin checks it.
4. The demo database is backed up.
5. The same version is released to the demo environment.
6. An automatic health check confirms that the app and database respond.
7. If something fails, the previous version is started again, and the backup is restored if the database structure changed.

A release may cause a short interruption, so none is made on presentation day.

**Keeping the VPS safe**

- The firewall allows only web traffic and SSH.
- SSH uses keys only: no password sign-in and no direct root sign-in.
- PostgreSQL and the API publish no ports. This matters because ports published by Docker can bypass common firewall tools such as UFW.
- Containers do not run as root where the image allows it.
- Passwords and keys are kept in a protected file on the VPS, never in GitHub or inside an image.
- Security updates are installed automatically, and image versions are fixed, not "latest".
- The app accepts only sign-ins created by the administrator, asks search engines not to list it, and uses strong passwords for its demo accounts. The proposal excludes unrestricted public deployment.

**Keeping it running**

- Containers restart after a crash or server reboot.
- Memory limits stop one container from taking down the others.
- Logs are limited in size so that they cannot fill the disk.
- An outside uptime check alerts the team if the site stops responding.

**Backups**

- Every night: the database and uploaded files, kept for 7 days.
- A copy is stored **outside the VPS**, because a backup on the same server is lost with it.
- The restore is rehearsed before release, on an empty database.

---

## 10. Database

Money is stored in whole sen to avoid rounding errors. Times are stored in UTC and shown in Malaysian time.

| Table | Main fields | New? |
|---|---|:---:|
| `users` | name, email, password hash, role, active, must change password | |
| `sessions` | user, token hash, expiry | Yes |
| `neighbourhoods` | name, need index, data source, active | |
| `categories` | name, active | Yes |
| `requests` | reference, submitter, area, category, title, description, status, dates; submitted urgency, cost and people; confirmed urgency, cost, people and feasibility | |
| `attachments` | request, original name, stored name, type, size | Yes |
| `clarifications` | request, question, officer, reply, dates | Yes |
| `request_events` | request, actor, event, previous and new status, note, time | |
| `scoring_versions` | method, weights or model file, training data version, metrics, active | Renamed |
| `priority_assessments` | request, inputs, input hash, score, factor points, version, time | |
| `priority_overrides` | assessment, action, original value, new value, reason, officer, time | Yes |
| `scenario_groups` | budget, officer, time; links the scenarios being compared | Yes |
| `allocation_scenarios` | group, policy, area limit, scoring version, totals, status | |
| `scenario_selections` | scenario, request, selected, cost and priority at that time, reason not selected | |
| `allocation_decisions` | scenario, request, officer, outcome, reason, time | |
| `admin_events` | administrator, action, old and new value, time | Yes |

**Protected by the database itself**

- Costs and people affected cannot be negative.
- A request can appear only once in a scenario, and have only one decision per scenario.
- Every request must point to a real area and category.
- Areas and categories in use are deactivated, not deleted, so old records stay correct.
- Audit events, scores and decisions are only ever added. The app has no function to edit or delete them.

---

## 11. API

All routes start with `/api`. "Own" means only the representative who created the request.

| Method | Route | Purpose | Who |
|---|---|---|---|
| POST | `/auth/login` | Sign in | Anyone |
| POST | `/auth/logout` | Sign out | Signed in |
| GET | `/auth/me` | Current user | Signed in |
| POST | `/auth/password` | Change own password | Signed in |
| GET | `/reference-data` | Active areas and categories | Signed in |
| GET | `/requests` | List, search and filter | Own / officer |
| POST | `/requests` | Create a draft | Representative |
| GET | `/requests/{id}` | Details and timeline | Own / officer |
| PATCH | `/requests/{id}` | Save a draft | Own |
| DELETE | `/requests/{id}` | Delete a draft | Own |
| POST | `/requests/{id}/submit` | Submit | Own |
| POST | `/requests/{id}/attachments` | Add a file | Own |
| GET | `/attachments/{id}` | Download a file | Own / officer |
| DELETE | `/attachments/{id}` | Remove a file from a draft | Own |
| PATCH | `/requests/{id}/status` | Start review, validate, reject, reopen, return to a round | Officer |
| POST | `/requests/{id}/clarifications` | Ask a question | Officer |
| POST | `/clarifications/{id}/reply` | Reply | Own |
| POST | `/priority-runs` | Score one or more requests | Officer |
| GET | `/priorities` | Ranked list with explanations | Officer |
| POST | `/assessments/{id}/override` | Retain, adjust or reject | Officer |
| POST | `/scenarios` | Run the chosen policies | Officer |
| GET | `/scenarios` | Past runs | Officer |
| GET | `/scenarios/{id}` | Selection, totals and diagnostics | Officer |
| POST | `/scenarios/{id}/approve` | Commit decisions | Officer |
| GET | `/dashboard` | Summary figures | Officer |
| GET | `/reports/allocations` | Report data or CSV | Officer |
| GET | `/health` | Confirms the app and database respond; shows no details | Anyone |
| GET, POST, PATCH | `/admin/users` | Manage accounts | Administrator |
| GET, POST, PATCH | `/admin/neighbourhoods` | Manage areas and need index | Administrator |
| GET, POST, PATCH | `/admin/categories` | Manage categories | Administrator |
| GET, POST | `/admin/scoring-versions` | View versions, set new weights | Administrator |
| POST | `/admin/scoring-versions/{id}/activate` | Change the active version | Administrator |
| GET | `/admin/events` | Administration history | Administrator |

**Submitting twice:** each submission carries a unique key, so a double click or lost connection cannot create two requests.

**Errors:** each error has a plain message, the field it belongs to and a support reference. Technical details go only to the server log.

---

## 12. Screens

| ID | Screen | User | Must do |
|---|---|---|---|
| UI-01 | Sign in | All | Clear errors; after a timeout, return to the same page with no lost work |
| UI-02 | My requests | Representative | List, status, clarifications needing a reply, create button |
| UI-03 | New request | Representative | Guided form, automatic draft saving, files, review before submitting, reference number |
| UI-04 | Request details | Representative, officer | Timeline, files, clarification and reply |
| UI-05 | Request queue | Officer | Search, filters, sorting, selecting several requests |
| UI-06 | Review | Officer | Submitted and confirmed values side by side; validate, ask, reject |
| UI-07 | Priorities | Officer | Ranked list, factor points, version, override, experimental ML score |
| UI-08 | New scenario | Officer | Budget, policies, area limit, number of eligible requests |
| UI-09 | Compare scenarios | Officer | Side-by-side results, differences, area shares |
| UI-10 | Confirm decision | Officer | What will change, reason, confirm, receipt |
| UI-11 | Dashboard and report | Officer | Area and category summaries, need-gap flag, filters, CSV, print |
| UI-12 | Administration | Administrator | Users, areas, categories, weights and versions |

### High-fidelity standard

- Real content on every screen, with no placeholder text.
- Every screen has normal, empty, loading, error, no-permission and success states where they apply.
- Works from 375 px wide phones to desktop. Tables become readable lists on small screens.
- One consistent set of colours, type, spacing and components.
- Status always uses text as well as colour.
- Nothing depends on hovering.
- Everything works by keyboard, with visible focus.

### Look and feel [D]

**The full design guidelines are in `design.md`, kept beside this file. Follow them for every screen.** Live previews are in the Adillocate design system: https://claude.ai/artifact/TR2ACZiF7K2TLzhESU1Ao2 (private until shared). The main points are:

- **Main rule:** amber marks what the system recommends; navy marks what a person does or has decided.
- **Colours:** navy `#1C2C4D`, amber `#FBB141` and blue `#6594CD` from the logo, with a darker blue `#2F619F` for links and focus.
- **Type:** Montserrat for headings and key figures, Source Sans 3 for all other text.
- **Icons:** Lucide. The filled spark is reserved for system recommendations.
- **Theme:** light only in this release.
- The app uses the names and values from the "CSS values" section of `design.md`, saved in `frontend/src/styles/tokens.css`.
- The name joins *adil* (fair) and "allocate". The app never claims that its results are guaranteed to be fair.

### Need-gap flag [D]

A neighbourhood is flagged when its need index is 60 or more **and** its share of approved funding is lower than its share of requested funding. The screen explains this rule and does not call it proof of unfairness.

### Reports

The report shows the budget, selected, rejected, deferred and pending requests, totals and reasons. It exports as CSV, and a print layout allows saving as PDF. Figures come only from committed decisions.

---

## 13. Security, privacy and quality rules

**Security**

- Passwords are stored with a strong one-way hash.
- Sessions use a secure, HTTP-only cookie, expire, and are cancelled on sign-out.
- Repeated failed sign-ins are slowed down, with the count shared by all server processes.
- All traffic uses HTTPS. The VPS is secured as described in section 9.
- New accounts must change their temporary password. Administrators can issue a new one.
- Changes to data are protected against cross-site requests.
- Every route checks the role, and every request checks ownership.
- Files: PDF, JPG or PNG; up to 5 MB each and 3 per request [D]. The content is checked, not only the file name. Files are stored privately under random names.
- Secrets stay out of the repository.

**Privacy**

- Demo data uses invented people, places and email addresses.
- Exports and logs leave out personal details that are not needed.
- Using real residents' data would need a separate legal and privacy review.

**Quality targets [P unless marked]**

| Area | Target |
|---|---|
| Speed, proposal target | 95% of ordinary operations within 3 seconds, with 500 requests and 20 simultaneous users |
| Speed, larger target [D] | The same 3 seconds with 10,000 requests and 200 simultaneous users, on the VPS, with the test traffic sent from another computer |
| Scenarios | Within 10 seconds for 100 eligible requests |
| Accessibility | Key flows checked against WCAG 2.2 AA |
| Usability | At least 80% of participants finish the three tasks unaided |
| Browsers | Current Chrome, Edge and Firefox |
| Recovery | Backup restored successfully before release |

---

## 14. Demo data

- **12 fictional neighbourhoods** with different need index values.
- **5 categories:** roads, drainage, public facilities, accessibility and community programmes.
- **About 120 requests** in every status, with at least 40 ready for a decision.
- **The three proposal examples** are kept as a separate test set, so their results stay exact.
- **Sets of 500 and 10,000 requests** for speed testing only.
- **Three demo accounts**, one per role, plus a second representative to prove that requests stay private.
- One command restores the demo data to its starting point.
- A visible note states that the data is synthetic.

The data will include useful contrasts, such as a high-need area with few requests, so the two policies give visibly different results.

---

## 15. Build phases

Each phase ends with something that runs. Dates are left out until the deadline is known.

### Phase 0: Agree the design
- [ ] Answer the questions in section 20
- [x] Name and logo chosen: Adillocate
- [ ] Approve `design.md` and the two example screens in the design system
- [ ] Freeze the lifecycle, database and API

**Finished when:** the team has approved the look and this plan.

### Phase 1: Foundation
- [ ] Project structure, Docker setup, PostgreSQL, migrations and demo data
- [ ] Sign-in, sessions and permissions
- [ ] Shared interface components and page layout
- [ ] Automatic tests on every change
- [ ] VPS secured, domain connected, and the first version released to staging over HTTPS

**Finished when:** each role signs in on the staging address and sees only its own area. *Covers FR-1; TC-01.*

### Phase 2: Requests and review
- [ ] Request form, drafts, attachments and tracking
- [ ] Officer queue, review and clarification
- [ ] Audit history

**Finished when:** a request can go from draft to validated, including one clarification. *Covers FR-2 to FR-5, FR-13 and FR-14; TC-02 to TC-05 and TC-14.*

### Phase 3: Priorities
- [ ] Formula, explanations and versions
- [ ] Ranked list and overrides

**Finished when:** the three proposal scores are reproduced exactly. *Covers FR-6 and FR-7; TC-06, TC-07 and TC-13.*

### Phase 4: Scenarios and approval
- [ ] Both policies and the comparison screen
- [ ] Confirmation, approval and safety checks

**Finished when:** the complete submit-to-approve journey works. *Covers FR-8 and FR-9; TC-08 and TC-09.*

> **Minimum working demo:** if time runs short, Phases 1–4 already show the whole idea.

### Phase 5: Dashboard, reports and administration
- [ ] Dashboard, CSV and print report
- [ ] Administration screens

**Finished when:** report totals match the database. *Covers FR-10 to FR-12; TC-10 to TC-12.*

### Phase 6: Machine learning
- [ ] Rubric and human labels (this can start during Phase 1)
- [ ] Training, evaluation and report
- [ ] Experimental score in the Priorities screen

**Finished when:** the comparison with the formula is documented, whichever wins.

### Phase 7: Final checks and handover
- [ ] Full test run, speed (both targets), security, accessibility and restore checks
- [ ] Usability sessions and fixes
- [ ] Demo environment released; backup, restore and rollback rehearsed
- [ ] User guide, run guide and demo rehearsal

**Finished when:** the release gate in section 16 is met.

### Who checks what

Based on the roles in the proposal.

| Person | Responsibility |
|---|---|
| Mohamed | Overall plan, design approval, scoring design, final acceptance |
| Islam | Code review, architecture, database, deployment |
| Zeinab | Demo data, label control, AI evaluation |
| Hussein | Requirements, wording, user guide, held-out labels |
| Salauddin | Testing, security, accessibility, held-out labels |

---

## 16. Testing and release gate

| Test | What must happen |
|---|---|
| TC-01 | A representative cannot reach officer functions |
| TC-02 | A valid request gets a unique reference and Submitted status |
| TC-03 | A bad cost, field or file is refused, with nothing half-saved |
| TC-04 | One representative cannot open another's request |
| TC-05 | A disallowed status change is refused |
| TC-06 | The same inputs and version give the same score |
| TC-07 | An override without a reason is refused |
| TC-08 | No scenario goes over budget |
| TC-09 | An unvalidated request cannot be approved |
| TC-10 | Dashboard totals match the filtered data |
| TC-11 | Report totals, reasons and times match the records |
| TC-12 | Only administrators can change reference data |
| TC-13 | Old scores remain after scoring again |
| TC-14 | A lost connection causes no lost draft and no duplicate |

**Extra tests [D]**

- The proposal's worked example gives exactly 80.50, 61.50, 68.75 and 149.25.
- Hundreds of random budgets never exceed the budget or area limit.
- On small cases, the optimiser matches a check of every possible combination.
- Two officers approving at the same time cannot fund a request twice.
- A failure halfway through approval leaves nothing changed.
- All database tests run on PostgreSQL, the same database used in the demo.
- Two people editing the same request cannot silently overwrite each other.
- Restarting the VPS brings the app back with all its data.
- PostgreSQL and the API cannot be reached directly from the internet.
- The larger speed target is measured, and the real result is reported even if it is missed.

### Release gate

- [ ] All release-critical journeys pass
- [ ] At least 95% of all executed tests pass
- [ ] No known critical or high security problem
- [ ] Budget and eligibility rules tested with both valid and invalid cases
- [ ] AI evaluation report complete
- [ ] Deployment and restore demonstrated
- [ ] Every remaining minor problem has a workaround and an owner

---

## 17. Demo script

1. Sign in as a representative and show that officer pages are blocked.
2. Submit a drainage request and note the reference number.
3. Sign in as an officer, ask a question, and let the representative reply.
4. Validate the request and run the scoring.
5. Open the explanation, then adjust one priority with a reason. Show that the original remains.
6. Enter a budget and compare urgent-first with balanced.
7. Try an invalid action, such as an override with no reason, and show that it is refused.
8. Approve a scenario and show the receipt and changed statuses.
9. Open the dashboard and export the report.
10. Show the formula-versus-ML results and the test evidence.

---

## 18. Risks

| Risk | Response |
|---|---|
| Not enough human labels | Keep the formula live; report ML as limited or incomplete |
| Labelling starts too late | Start the rubric and labels during Phase 1 |
| Too much work before the deadline | Finish Phases 1–4 first; cut ML polish and extra dashboard views before core functions |
| Requirements keep changing | Freeze the design after Phase 0; record later changes with their impact |
| VPS or internet fails on presentation day | Have the same version and data ready on a laptop; keep a recorded backup |
| VPS is attacked or lost | Closed ports, key-only SSH, updates, and backups stored elsewhere |
| Staging work slows the demo | Memory limits; switch staging off during the demo; never test speed while presenting |
| Large speed target is missed | The proposal's target stays the release requirement; report the larger result and the slowest steps |
| Results mistaken for real policy | Label data as synthetic and scores as recommendations |

---

## 19. Changes to record against the proposal

These should go in the project's change log, because the proposal is the approved baseline.

1. A larger speed target (10,000 requests, 200 simultaneous users) is tested in addition to the proposal's target.
2. New lifecycle paths: early rejection, reopening, rejecting a recommendation and returning a deferred request.
3. New inputs: feasibility rating, neighbourhood need index and officer-confirmed values.
4. Exact definitions of "urgent-first", "balanced" and the need-gap flag.
5. Additional database tables and API routes.
6. Administrator-created accounts, with no public sign-up.
7. The product name Adillocate, used beside the official project title.
8. Specific file limits, factor conversions and label numbers.
9. PostgreSQL runs in a container on the VPS, replacing the managed database in the budget. This may cost less, but the team takes over backups, updates and monitoring. The hosting and database budget lines should be reviewed.

---

## 20. Decisions still needed

| # | Question | If nobody decides |
|---|---|---|
| 1 | What is the deadline? | Build in the phase order above |
| 2 | Is the design in `design.md` approved? | It is used as it stands |
| 3 | Which VPS will be used (provider, size, operating system), and who has access? | Ubuntu LTS at the starting size in section 9, managed by Islam |
| 4 | Which domain name will be used? | A low-cost domain is bought; the proposal already has a budget line for it |
| 5 | Is English enough, or is Malay needed too? | English only |
| 6 | Can all five members label requests? | The formula stays live and ML is reported as limited |
| 7 | Who will take part in the usability test? | The team recruits at least five people outside the group |

**Next step:** answer questions 1 and 2, which includes approving `design.md`. Coding starts after that approval. The VPS and domain (questions 3 and 4) are needed before Phase 1 can finish.
