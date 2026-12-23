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
