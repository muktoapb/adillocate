# Build log

The whole process from start to finish, newest step last. Each step names what was built, what was decided and how it was checked. Times are Malaysian.

## Step 0. Starting point (23 Dec 2026)

- The repository was empty. The build plan, design guidelines and logos existed only on Mukto's computer. They are now in `plan.md`, `design.md` and `frontend/src/assets/logo/`.
- Mukto approved `design.md`, asked for everything to be finished the same day, and chose to host on their own Dokploy.
- Dokploy already handles HTTPS and domains, so the hand-managed VPS steps in section 9 of the plan are replaced. See `docs/deployment.md`.

## Step 1. Server foundation

- PostgreSQL tables from section 10 of the plan, with Alembic migrations.
- The database itself refuses to edit or delete scores, decisions and history. A trigger protects these tables, so even a mistake in the app cannot rewrite them.
- Sign-in with Argon2 password hashes and sessions kept in PostgreSQL. Failed sign-ins are counted in the database, so all server processes share the count.
- Each route checks the role, and each request checks its owner.

## Step 2. Requests, scoring, scenarios and approval (server)

- Every status change goes through one function that holds the lifecycle from section 5. Anything not listed there is refused.
- The formula uses exact decimal numbers.
- Urgent-first and balanced policies. The optimiser works in floating point, so every plan is checked again in whole sen. A plan that breaks a limit is ruled out and the optimiser runs again.
- When two plans have the same total priority, balanced takes the cheaper one.
- Approval locks the requests, checks that nothing has changed, and saves everything together or nothing.

## Step 3. Demo data and machine-learning code

- 120 invented requests in 12 invented neighbourhoods. They pass through the real lifecycle code, including two past budget rounds.
- 200 synthetic cases with five blank rating sheets, one per team member. The training command refuses to run until people have filled them in, because invented ratings would prove nothing.

## Step 4. Server tests

- 56 tests on PostgreSQL cover the server side of TC-01 to TC-14 and the extra server tests in section 16. They include two officers approving at once, a failure halfway through approval, 300 random budgets, and a check of the optimiser against every possible combination.
- The proposal's worked example gives exactly 80.50, 61.50, 68.75 and 149.25.
- **Bug found and fixed:** "start review" and "reopen" both lead to In review, so an officer could have reopened a scored request without a reason and kept its old score. Each action now names the one status it can start from, and a test covers it.

## Step 5. The 12 screens

- React and TypeScript, using only the names and values in `design.md`. Fonts are served by the app, so it works without internet.
- Amber appears only on system recommendations and the Decision pending status. Main buttons and recorded decisions are navy.
- Drafts are stored on the device at every change and sent to the server after a short pause. The device copy is removed only when the server has the same text, so a lost connection or an ended session loses nothing.
- After a session ends, the sign-in screen opens over the same address, so the person returns to the same page.
