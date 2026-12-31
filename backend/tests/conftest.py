"""Tests run on PostgreSQL, the database used in the demo. Set TEST_DATABASE_URL to an empty database."""

import os
import secrets
import tempfile

os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://adillocate:adillocate@localhost:5432/adillocate_test"
)
os.environ["COOKIE_SECURE"] = "false"
os.environ["UPLOAD_DIR"] = tempfile.mkdtemp()
# Nothing listens here, so a test can never reach the real service.
os.environ["OPENROUTER_URL"] = "http://127.0.0.1:9/api/v1"

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.db import SessionLocal, engine
from app.main import app
from app.models import Base, Category, Neighbourhood, ScoringVersion, User
from app.security import hasher

PASSWORD = "correct horse battery"
HASH = hasher.hash(PASSWORD)


@pytest.fixture(scope="session", autouse=True)
def schema():
    if not engine.url.database.endswith("_test"):
        pytest.exit("Tests erase the database, so its name must end in _test.")
    with engine.begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public"))
    command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture(autouse=True)
def world():
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with SessionLocal() as db:
        db.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
        for key, role in (("rep", "representative"), ("rep2", "representative"), ("officer", "officer"),
                          ("officer2", "officer"), ("admin", "administrator")):
            db.add(User(name=key.title(), email=f"{key}@example.com", role=role, password_hash=HASH,
                        must_change_password=False))
        db.add_all([Neighbourhood(name="North", need_index=62), Neighbourhood(name="South", need_index=46),
                    Neighbourhood(name="West", need_index=45), Category(name="Roads"), Category(name="Drainage")])
        db.add(ScoringVersion(name="Formula v1", urgency_weight=30, impact_weight=25, need_weight=25,
                              feasibility_weight=20, active=True))
        db.commit()


def client(key: str | None = None) -> TestClient:
    c = TestClient(app, headers={"X-Requested-With": "adillocate"}, raise_server_exceptions=False)
    if key:
        r = c.post("/api/auth/login", json={"email": f"{key}@example.com", "password": PASSWORD})
        assert r.status_code == 200, r.text
    return c


@pytest.fixture
def anon():
    return client()


@pytest.fixture
def rep():
    return client("rep")


@pytest.fixture
def rep2():
    return client("rep2")


@pytest.fixture
def officer():
    return client("officer")


@pytest.fixture
def officer2():
    return client("officer2")


@pytest.fixture
def admin():
    return client("admin")


GOOD = {"title": "Drainage repair", "description": "Water enters homes.", "neighbourhood_id": 1, "category_id": 2,
        "urgency": 5, "cost_sen": 12_000_000, "people": 900}


def key() -> str:
    return secrets.token_hex(8)


def ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json() if response.content else None


def draft(rep, **fields):
    return ok(rep.post("/api/requests", json=GOOD | fields | {"client_key": key()}), 201)


def submitted(rep, **fields):
    r = draft(rep, **fields)
    return ok(rep.post(f"/api/requests/{r['id']}/submit", json={"version": r["version"], "submit_key": key()}))


def act(officer, r, action, **fields):
    return officer.patch(f"/api/requests/{r['id']}/status", json={"action": action, "version": r["version"]} | fields)


def in_review(rep, officer, **fields):
    return ok(act(officer, submitted(rep, **fields), "start_review"))


def validated(rep, officer, feasibility=4, **fields):
    r = in_review(rep, officer, **fields)
    v = r["submitted"]
    return ok(act(officer, r, "validate", urgency=v["urgency"], cost_sen=v["cost_sen"], people=v["people"],
                  feasibility=feasibility))


def scored(rep, officer, **fields):
    r = validated(rep, officer, **fields)
    done = ok(officer.post("/api/priority-runs", json={"request_ids": [r["id"]]}))
    assert not done["skipped"]
    return ok(officer.get(f"/api/requests/{r['id']}")) | {"score": done["scored"][0]["score"]}


def examples(rep, officer):
    """The three requests printed in the proposal."""
    return [
        scored(rep, officer),
        scored(rep, officer, title="Playground", neighbourhood_id=2, urgency=3, people=600, cost_sen=8_000_000),
        scored(rep, officer, title="Street lights", neighbourhood_id=3, urgency=4, people=300, cost_sen=6_000_000,
               feasibility=5),
    ]


def scenario(officer, budget=18_000_000, limit=100, **extra):
    return ok(officer.post("/api/scenarios", json={
        "budget_sen": budget, "policies": ["urgent_first", "balanced"], "area_limit_pct": limit} | extra), 201)
