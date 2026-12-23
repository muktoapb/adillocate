# Adillocate

**AI Community Resource Allocation System.** A web app that helps a municipality decide which community requests to fund when the budget cannot cover them all. The system recommends and a person decides.

This is a prototype with invented data for one fictional municipality. It must not be used with real residents' data without a separate legal and privacy review.

## Run it on a laptop

You need Docker.

```sh
cp .env.example .env      # then fill in POSTGRES_PASSWORD and DEMO_PASSWORD
docker compose -f compose.yml -f compose.dev.yml up --build
```

Open http://localhost:8080. The demo accounts all use your `DEMO_PASSWORD`:

| Account | Role |
|---|---|
| `representative@demo.adillocate.example` | Community representative |
| `representative2@demo.adillocate.example` | A second representative, to show that requests stay private |
| `officer@demo.adillocate.example` | Council officer |
| `admin@demo.adillocate.example` | Administrator |

To put the demo data back to its starting point (**this removes everything in the database**):

```sh
docker compose run --rm adillocate-migrate python -m seed --reset
```

## Documents

| File | What it holds |
|---|---|
| [docs/build-log.md](docs/build-log.md) | The whole process, start to finish |
| [docs/status.md](docs/status.md) | What is finished, what is left and who can do it |
| [docs/deployment.md](docs/deployment.md) | Hosting on Dokploy, updates, backups and restore |
| [docs/user-guide.md](docs/user-guide.md) | How each role uses the app, and the demo script |
| [docs/test-report.md](docs/test-report.md) | Test results and measured speed |
| [docs/labelling-rubric.md](docs/labelling-rubric.md) | How the team rates cases for the machine-learning experiment |
| [docs/change-log.md](docs/change-log.md) | Differences from the proposal and the plan |
| [plan.md](plan.md), [design.md](design.md) | The build plan and the design guidelines |

## Work on the code

```sh
# Server tests. They need PostgreSQL 17 on port 5432 with user and password "adillocate".
cd backend && python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt pytest httpx && ./run_tests.sh

# Browser tests. They need the app running with freshly reset demo data, and they change that data.
cd frontend && npm ci && npx playwright install chromium && DEMO_PASSWORD=... npm run e2e
```

Set `API_DOCS=true` in `.env` to read the interactive API documentation at `/api/docs`.
