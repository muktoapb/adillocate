import csv
import io
import itertools
import random
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from unittest.mock import patch

import pytest
from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import AllocationDecision, Request
from app.routes import scenarios as route
from app.services import scenarios as engine
from app.services import scoring
from tests.conftest import act, client, examples, ok, scenario, scored, validated


def test_proposal_scores(rep, officer):
    assert [r["score"] for r in examples(rep, officer)] == [80.5, 61.5, 68.75]


def test_same_inputs_same_score():  # TC-06
    inputs = {"urgency": 5, "people": 900, "need_index": 62, "feasibility": 4}
    w = {"urgency": 30, "impact": 25, "need": 25, "feasibility": 20}
    a, b = scoring.calculate(inputs, w), scoring.calculate(dict(reversed(inputs.items())), w)
    assert a == b and sum(Decimal(f["points"]) for f in a.factors) == a.score
    assert scoring.explain(a.score, a.factors) == "Urgency contributed the most (30.00 of 80.50 points)."
    with pytest.raises(scoring.MissingInputs, match="feasibility rating"):
        scoring.calculate(inputs | {"feasibility": None}, w)


@pytest.mark.parametrize("people,value", [(0, 0), (1, 20), (49, 20), (50, 40), (199, 40), (200, 60), (499, 60),
                                          (500, 80), (1999, 80), (2000, 100)])
def test_people_bands(people, value):
    assert scoring.people_to_value(people) == value


def current(officer, request_id):
    return next(i for i in ok(officer.get("/api/priorities"))["items"] if i["id"] == request_id)


def test_overrides(rep, officer):  # TC-07
    r = scored(rep, officer)
    url = f"/api/assessments/{current(officer, r['id'])['assessment']['id']}/override"
    assert officer.post(url, json={"action": "adjust", "value": 90}).status_code == 422
    assert officer.post(url, json={"action": "adjust", "value": 90, "reason": "  "}).status_code == 422
    assert officer.post(url, json={"action": "adjust", "value": 101, "reason": "x"}).status_code == 422
    ok(officer.post(url, json={"action": "adjust", "value": 90, "reason": "School term"}))
    now = current(officer, r["id"])
    assert now["priority"] == 90 and now["assessment"]["score"] == 80.5
    assert now["override"]["original_value"] == 80.5
    ok(officer.post(url, json={"action": "reject", "reason": "Wrong people count"}))
    assert ok(officer.get(f"/api/requests/{r['id']}"))["status"] == "validated"
    assert officer.post(url, json={"action": "retain", "reason": "x"}).status_code == 409


def test_old_scores_remain(rep, officer, admin):  # TC-13
    r = scored(rep, officer)
    v = ok(admin.post("/api/admin/scoring-versions", json={
        "name": "Formula v2", "urgency_weight": 40, "impact_weight": 20, "need_weight": 20, "feasibility_weight": 20}), 201)
    ok(admin.post(f"/api/admin/scoring-versions/{v['id']}/activate"))
    assert current(officer, r["id"])["out_of_date"]
    ok(officer.post("/api/priority-runs", json={"request_ids": [r["id"]]}))
    history = ok(officer.get(f"/api/requests/{r['id']}/priority-history"))
    assert [(h["version"], h["score"]) for h in history] == [("Formula v2", 83.4), ("Formula v1", 80.5)]


def test_reopen_needs_new_score(rep, officer):
    r = scored(rep, officer)
    assert act(officer, r, "reopen").status_code == 422
    r = ok(act(officer, r, "reopen", reason="Cost changed"))
    assert r["status"] == "in_review" and r["priority"] is None
    assert officer.post("/api/scenarios", json={"budget_sen": 1, "policies": ["balanced"]}).status_code == 409


def test_proposal_scenario(rep, officer):
    a, _, c = examples(rep, officer)
    for option in scenario(officer)["options"]:
        assert set(option["selected_ids"]) == {a["id"], c["id"]}
        assert option["total_cost_sen"] == 18_000_000 and option["total_priority"] == 149.25


def test_area_limit_names_impossible_requests(rep, officer):
    a, *_ = examples(rep, officer)
    balanced = scenario(officer, limit=40)["options"][1]
    assert "never be selected" in balanced["not_selected"][str(a["id"])]
    nothing = scenario(officer, budget=100)
    assert all(o["funded_count"] == 0 for o in nothing["options"])
    assert officer.post(f"/api/scenarios/{nothing['id']}/approve", json={"reason": "x"}).status_code == 409


def items(rng, n, cost=(1, 5_000_000)):
    return [engine.Item(k, f"R-{k}", rng.randint(1, 3), rng.randint(1, 5), rng.randint(*cost), rng.randint(0, 10_000))
            for k in range(n)]


def test_random_budgets_never_exceed_limits():  # TC-08
    rng = random.Random(1)
    for _ in range(300):
        pool, budget, pct = items(rng, rng.randint(1, 25)), rng.randint(1, 30_000_000), rng.randint(1, 100)
        for plan, cap in ((engine.urgent_first(pool, budget), None),
                          (engine.balanced(pool, budget, pct), engine.area_cap(budget, pct))):
            engine.check(pool, plan, budget, cap)
            assert set(plan.reasons) == {i.id for i in pool} - set(plan.selected)


def test_optimiser_matches_every_combination():
    rng = random.Random(2)
    for _ in range(60):
        pool, budget, pct = items(rng, 9, (1, 400)), rng.randint(200, 1500), rng.choice([30, 50, 100])
        cap, best = engine.area_cap(budget, pct), (0, 0)
        for size in range(len(pool) + 1):
            for combo in itertools.combinations(pool, size):
                cost = sum(i.cost for i in combo)
                if cost <= budget and all(sum(i.cost for i in combo if i.area_id == a) <= cap for a in (1, 2, 3)):
                    best = max(best, (sum(i.priority for i in combo), -cost))
        chosen = [i for i in pool if i.id in engine.balanced(pool, budget, pct).selected]
        assert (sum(i.priority for i in chosen), -sum(i.cost for i in chosen)) == best


def test_same_inputs_same_plan_and_exact_sen():
    pool = [engine.Item(k, f"R-{k}", 1, 3, 10**9 + 1, 5000) for k in range(3)]
    assert len(engine.balanced(pool, 2 * 10**9 + 1, 100).selected) == 1  # two would be one sen over
    pool = items(random.Random(3), 100)
    assert engine.balanced(pool, 60_000_000, 40) == engine.balanced(pool[::-1], 60_000_000, 40)


def test_slow_run_saves_nothing(rep, officer):
    examples(rep, officer)
    with patch.object(engine, "balanced", side_effect=engine.TooSlow):
        r = officer.post("/api/scenarios", json={"budget_sen": 18_000_000, "policies": ["urgent_first", "balanced"]})
    assert r.status_code == 422 and ok(officer.get("/api/scenarios"))["total"] == 0


def test_approval_commits_everything(rep, officer):
    a, b, c = examples(rep, officer)
    run = scenario(officer)
    url = f"/api/scenarios/{run['options'][1]['id']}/approve"
    assert officer.post(url, json={"reason": ""}).status_code == 422
    assert officer.post(url, json={"reason": "x", "rejected": [{"request_id": a["id"], "reason": "x"}]}).status_code == 422
    done = ok(officer.post(url, json={"reason": "Best cover"}))
    assert [o["status"] for o in done["options"]] == ["not_chosen", "approved"]
    status = {r["id"]: ok(rep.get(f"/api/requests/{r['id']}"))["status"] for r in (a, b, c)}
    assert status == {a["id"]: "approved", b["id"]: "deferred", c["id"]: "approved"}
    assert officer.post(url, json={"reason": "again"}).status_code == 409
    b = ok(act(officer, ok(officer.get(f"/api/requests/{b['id']}")), "return_to_round"))
    assert b["status"] == "decision_pending" and b["priority"] == 61.5


def test_decline_at_approval(rep, officer):
    _, b, _ = examples(rep, officer)
    run = scenario(officer)
    ok(officer.post(f"/api/scenarios/{run['id']}/approve", json={
        "reason": "ok", "rejected": [{"request_id": b["id"], "reason": "Duplicate"}]}))
    assert ok(rep.get(f"/api/requests/{b['id']}"))["decision"]["reason"] == "Duplicate"


def test_unvalidated_and_changed_requests_cannot_be_approved(rep, officer):  # TC-09
    waiting = validated(rep, officer)
    a, *_ = examples(rep, officer)
    run = scenario(officer)
    assert waiting["id"] not in {r["id"] for r in run["requests"]}
    ids = {"request_ids": [waiting["id"]], "budget_sen": 1, "policies": ["balanced"]}
    assert officer.post("/api/scenarios", json=ids).status_code == 409
    ok(officer.post(f"/api/assessments/{current(officer, a['id'])['assessment']['id']}/override",
                    json={"action": "adjust", "value": 10, "reason": "x"}))
    r = officer.post(f"/api/scenarios/{run['id']}/approve", json={"reason": "x"})
    assert r.status_code == 409 and a["reference"] in r.json()["error"]["message"]
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(AllocationDecision)) == 0


def test_two_officers_cannot_fund_twice(rep, officer):
    examples(rep, officer)
    runs = [scenario(officer), scenario(officer)]
    people = [client("officer"), client("officer2")]
    with ThreadPoolExecutor(2) as pool:
        codes = list(pool.map(
            lambda k: people[k].post(f"/api/scenarios/{runs[k]['id']}/approve", json={"reason": "x"}).status_code, (0, 1)))
    assert sorted(codes) == [200, 409]
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).where(AllocationDecision.outcome == "approved")) == 2


def test_failure_halfway_changes_nothing(rep, officer):
    examples(rep, officer)
    run, calls, real = scenario(officer), [], route.move

    def breaks(*args):
        calls.append(1)
        if len(calls) == 2:
            raise RuntimeError("power cut")
        real(*args)

    with patch.object(route, "move", breaks):
        r = officer.post(f"/api/scenarios/{run['id']}/approve", json={"reason": "x"})
    assert r.status_code == 500 and "power cut" not in r.text and r.json()["error"]["reference"]
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(AllocationDecision)) == 0
        assert set(db.scalars(select(Request.status))) == {"decision_pending"}
    ok(officer.post(f"/api/scenarios/{run['id']}/approve", json={"reason": "x"}))


def test_dashboard_and_report_match(rep, officer):  # TC-10 and TC-11
    examples(rep, officer)
    scored(rep, officer, title="=HYPERLINK(1)", neighbourhood_id=1, cost_sen=4_000_050)
    run = scenario(officer)
    ok(officer.post(f"/api/scenarios/{run['id']}/approve", json={"reason": "Because"}))
    report = ok(officer.get("/api/reports/allocations"))
    total = sum(r["cost_sen"] for r in report["rows"] if r["outcome"] == "approved")
    dash = ok(officer.get("/api/dashboard"))
    assert dash["approved_sen"] == total == report["totals"]["approved"]["cost_sen"]
    assert dash["requested_sen"] == 30_000_050 == sum(n["requested_sen"] for n in dash["neighbourhoods"])
    north = ok(officer.get("/api/dashboard", params={"neighbourhood_id": 1}))
    assert north["requests"] == 2 and north["requested_sen"] == 16_000_050
    assert ok(officer.get("/api/dashboard", params={"date_to": "2020-01-01"}))["requests"] == 0
    rows = list(csv.reader(io.StringIO(officer.get("/api/reports/allocations?format=csv").text.lstrip("\ufeff"))))
    risky = next(r for r in rows if "HYPERLINK" in r[1])
    assert risky[1].startswith("'=") and risky[5] == "40000.50" and risky[6] == "Because"


def test_need_gap(rep, officer):
    # North (need 62) asks for most of the money and receives none of it.
    scored(rep, officer, neighbourhood_id=1, cost_sen=20_000_000)
    scored(rep, officer, neighbourhood_id=2, cost_sen=1_000_000)
    run = scenario(officer, budget=1_000_000)
    ok(officer.post(f"/api/scenarios/{run['id']}/approve", json={"reason": "x"}))
    gaps = {n["name"]: n["need_gap"] for n in ok(officer.get("/api/dashboard"))["neighbourhoods"]}
    assert gaps == {"North": True, "South": False}


def test_accounts(admin, anon):
    u = ok(admin.post("/api/admin/users", json={"name": "New", "email": "New@Example.com", "role": "officer"}), 201)
    assert admin.post("/api/admin/users", json={"name": "N", "email": "new@example.com", "role": "officer"}).status_code == 422
    login = {"email": "new@example.com", "password": u["temporary_password"]}
    assert ok(anon.post("/api/auth/login", json=login))["must_change_password"]
    assert anon.get("/api/requests").json()["error"]["code"] == "password_change_required"
    change = {"current_password": login["password"], "new_password": "short"}
    assert anon.post("/api/auth/password", json=change).status_code == 422
    ok(anon.post("/api/auth/password", json=change | {"new_password": "a much longer one"}))
    ok(anon.get("/api/requests"))
    ok(admin.patch(f"/api/admin/users/{u['id']}", json={"active": False}))
    assert anon.get("/api/requests").status_code == 401
    me = ok(admin.get("/api/auth/me"))
    assert admin.patch(f"/api/admin/users/{me['id']}", json={"active": False}).status_code == 409


def test_reference_data_and_weights(admin, rep):
    bad = {"name": "Bad", "urgency_weight": 50, "impact_weight": 50, "need_weight": 50, "feasibility_weight": 0}
    assert admin.post("/api/admin/scoring-versions", json=bad).status_code == 422
    ok(admin.patch("/api/admin/neighbourhoods/3", json={"active": False, "need_index": 50}))
    assert [n["name"] for n in ok(rep.get("/api/reference-data"))["neighbourhoods"]] == ["North", "South"]
    event = ok(admin.get("/api/admin/events"))["items"][0]
    assert event["old"] == {"active": True, "need_index": 45} and event["new"] == {"active": False, "need_index": 50}


def test_lists_can_be_sorted_and_the_rank_stays(rep, officer):
    first, second, third = (r["id"] for r in examples(rep, officer))  # 80.50, 61.50, 68.75
    ranks = {first: 1, third: 2, second: 3}

    def ids(url):
        return [i["id"] for i in ok(officer.get(url))["items"]]

    for sort, order in {"priority": [first, third, second], "priority_low": [second, third, first],
                        "cost_low": [third, second, first], "urgency_low": [second, third, first],
                        "people": [first, second, third], "oldest": [first, second, third],
                        "sent": [third, second, first]}.items():
        rows = ok(officer.get(f"/api/priorities?sort={sort}"))["items"]
        assert [i["id"] for i in rows] == order, sort
        assert {i["id"]: i["rank"] for i in rows} == ranks, sort
        if not sort.startswith("priority"):
            assert ids(f"/api/requests?sort={sort}") == order, sort
    assert ids("/api/requests?sort=title") == ids("/api/requests?sort=title_z")[::-1]
    assert ids("/api/requests?sort=area") == ids("/api/requests?sort=area_z")[::-1]
    found = ok(officer.get("/api/priorities?q=playground"))
    assert found["total"] == 1 and found["items"][0]["rank"] == 3
    assert officer.get("/api/priorities?sort=nonsense").status_code == 422
