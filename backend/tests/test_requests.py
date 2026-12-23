import io

import pytest
from PIL import Image
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.db import SessionLocal
from tests.conftest import GOOD, PASSWORD, act, client, draft, in_review, key, ok, scored, submitted


def png():
    out = io.BytesIO()
    Image.new("RGB", (4, 4)).save(out, "PNG")
    return out.getvalue()


# TC-01 and TC-12: every protected route, for every role that must not reach it.
OFFICER = [("GET", "/api/priorities"), ("POST", "/api/priority-runs"), ("GET", "/api/scenarios"),
           ("POST", "/api/scenarios"), ("POST", "/api/scenarios/1/approve"), ("GET", "/api/dashboard"),
           ("GET", "/api/reports/allocations"), ("PATCH", "/api/requests/1/status"),
           ("POST", "/api/requests/1/clarifications"), ("POST", "/api/assessments/1/override"),
           ("GET", "/api/scenarios/eligible"), ("GET", "/api/requests/1/priority-history")]
ADMIN = [("GET", "/api/admin/users"), ("POST", "/api/admin/users"), ("PATCH", "/api/admin/users/1"),
         ("POST", "/api/admin/neighbourhoods"), ("PATCH", "/api/admin/neighbourhoods/1"),
         ("POST", "/api/admin/categories"), ("PATCH", "/api/admin/categories/1"),
         ("POST", "/api/admin/scoring-versions"), ("POST", "/api/admin/scoring-versions/1/activate"),
         ("GET", "/api/admin/events")]


def test_roles_are_enforced(anon, rep, officer, admin):
    for method, url in OFFICER + ADMIN + [("GET", "/api/requests"), ("GET", "/api/reference-data")]:
        assert anon.request(method, url).status_code == 401, url
    for method, url in OFFICER:
        assert rep.request(method, url).status_code == 403, url
        assert admin.request(method, url).status_code == 403, url
    for method, url in ADMIN:
        assert rep.request(method, url).status_code == 403, url
        assert officer.request(method, url).status_code == 403, url
    assert admin.get("/api/requests").status_code == 403
    assert officer.post("/api/requests", json=GOOD | {"client_key": key()}).status_code == 403


def test_other_sites_cannot_make_changes(rep):
    r = rep.post("/api/requests", json=GOOD | {"client_key": key()}, headers={"X-Requested-With": "x"})
    assert r.status_code == 403


def test_sign_out_and_failed_sign_ins(rep):
    ok(rep.post("/api/auth/logout"), 204)
    assert rep.get("/api/auth/me").status_code == 401
    c = client()
    for _ in range(5):
        assert c.post("/api/auth/login", json={"email": "rep@example.com", "password": "no"}).status_code == 401
    blocked = c.post("/api/auth/login", json={"email": "rep@example.com", "password": PASSWORD})
    assert blocked.status_code == 429


def test_submit_gets_unique_reference(rep):  # TC-02
    a, b = submitted(rep), submitted(rep)
    assert a["status"] == "submitted" and a["reference"].startswith("R-") and a["reference"] != b["reference"]


@pytest.mark.parametrize("bad", [{"cost_sen": -1}, {"urgency": 6}, {"people": -5}, {"title": "x" * 121},
                                 {"neighbourhood_id": 99}, {"cost_sen": "abc"}])
def test_bad_values_save_nothing(rep, bad):  # TC-03
    r = rep.post("/api/requests", json=GOOD | bad | {"client_key": key()})
    assert r.status_code == 422 and next(iter(bad)) in r.json()["error"]["fields"]
    assert ok(rep.get("/api/requests"))["total"] == 0


def test_incomplete_draft_cannot_be_sent(rep):
    r = draft(rep, title="", cost_sen=None)
    e = rep.post(f"/api/requests/{r['id']}/submit", json={"version": r["version"], "submit_key": key()})
    assert e.status_code == 422 and set(e.json()["error"]["fields"]) == {"title", "cost_sen"}
    assert ok(rep.get(f"/api/requests/{r['id']}"))["status"] == "draft"


def test_files(rep, rep2, officer):  # TC-03 and TC-04
    r = draft(rep)
    url = f"/api/requests/{r['id']}/attachments"
    for bad in (b"MZ not a picture", b"\x89PNG\r\n\x1a\nbroken", b"%PDF-1.7\n" + b"0" * (5 * 1024 * 1024)):
        assert rep.post(url, files={"file": ("a.png", bad)}).status_code == 422
    a = ok(rep.post(url, files={"file": ("../../photo.png", png())}), 201)
    assert a["name"] == "photo.png"
    assert rep2.post(url, files={"file": ("a.png", png())}).status_code == 404
    assert rep2.get(f"/api/attachments/{a['id']}").status_code == 404
    assert officer.get(f"/api/attachments/{a['id']}").status_code == 404  # still a draft
    assert rep.get(f"/api/attachments/{a['id']}").content == png()
    for _ in range(2):
        ok(rep.post(url, files={"file": ("a.png", png())}), 201)
    assert rep.post(url, files={"file": ("a.png", png())}).status_code == 422
    ok(rep.delete(f"/api/attachments/{a['id']}"), 204)
    ok(rep.delete(f"/api/requests/{r['id']}"), 204)
    assert rep.get(f"/api/requests/{r['id']}").status_code == 404


def test_requests_stay_private(rep, rep2, officer):  # TC-04
    r = draft(rep)
    url = f"/api/requests/{r['id']}"
    assert officer.get(url).status_code == 404  # officers do not see drafts
    assert ok(rep2.get("/api/requests"))["total"] == 0
    assert rep2.get(url).status_code == 404
    assert rep2.delete(url).status_code == 404
    assert rep2.patch(url, json=GOOD | {"version": 1}).status_code == 404
    assert rep2.post(f"{url}/submit", json={"version": 1, "submit_key": key()}).status_code == 404


def test_disallowed_status_changes(rep, officer):  # TC-05
    r = submitted(rep)
    for action in ("validate", "reject", "reopen", "return_to_round"):
        bad = act(officer, r, action, reason="x", urgency=1, cost_sen=1, people=1, feasibility=1)
        assert bad.status_code == 409, action
    assert ok(officer.get(f"/api/requests/{r['id']}"))["status"] == "submitted"
    assert rep.patch(f"/api/requests/{r['id']}", json=GOOD | {"version": r["version"]}).status_code == 409
    assert rep.delete(f"/api/requests/{r['id']}").status_code == 409


def test_starting_a_review_cannot_replace_reopening(rep, officer):
    # Both lead to In review, but reopening needs a reason and removes the score.
    assert act(officer, scored(rep, officer), "start_review").status_code == 409


def test_reject_needs_reason_and_is_final(rep, officer):
    r = in_review(rep, officer)
    assert act(officer, r, "reject").status_code == 422
    r = ok(act(officer, r, "reject", reason="Not council land."))
    assert r["status"] == "rejected"
    assert act(officer, r, "start_review").status_code == 409
    seen = ok(rep.get(f"/api/requests/{r['id']}"))["events"][-1]
    assert seen["note"] == "Not council land." and seen["actor"] == "Council officer"


def test_clarification_and_history(rep, rep2, officer):
    r = in_review(rep, officer)
    r = ok(officer.post(f"/api/requests/{r['id']}/clarifications", json={"question": "Where?", "version": r["version"]}), 201)
    c = r["clarifications"][0]["id"]
    assert rep2.post(f"/api/clarifications/{c}/reply", json={"reply": "x"}).status_code == 404
    r = ok(rep.post(f"/api/clarifications/{c}/reply", json={"reply": "By the school."}))
    assert r["status"] == "submitted"
    assert rep.post(f"/api/clarifications/{c}/reply", json={"reply": "again"}).status_code == 409
    assert [e["event"] for e in r["events"]] == [
        "submitted", "review_started", "clarification_requested", "clarification_answered"]


def test_original_values_are_kept(rep, officer):
    r = in_review(rep, officer)
    assert act(officer, r, "validate", urgency=4).status_code == 422
    r = ok(act(officer, r, "validate", urgency=4, cost_sen=1, people=10, feasibility=3))
    assert r["submitted"] == {"urgency": 5, "cost_sen": 12_000_000, "people": 900}
    assert r["confirmed"]["urgency"] == 4 and r["cost_sen"] == 1


def test_sending_twice_makes_one_request(rep):  # TC-14
    body = GOOD | {"client_key": key()}
    a, b = ok(rep.post("/api/requests", json=body), 201), ok(rep.post("/api/requests", json=body), 201)
    assert a["id"] == b["id"]
    send = {"version": a["version"], "submit_key": key()}
    first = ok(rep.post(f"/api/requests/{a['id']}/submit", json=send))
    second = ok(rep.post(f"/api/requests/{a['id']}/submit", json=send))
    assert first["reference"] == second["reference"] and len(second["events"]) == 1
    assert ok(rep.get("/api/requests"))["total"] == 1


def test_stale_edits_are_refused(rep, officer, officer2):
    r = draft(rep)
    ok(rep.patch(f"/api/requests/{r['id']}", json=GOOD | {"title": "New", "version": 1}))
    assert rep.patch(f"/api/requests/{r['id']}", json=GOOD | {"title": "Old", "version": 1}).status_code == 409
    assert ok(rep.get(f"/api/requests/{r['id']}"))["title"] == "New"
    s = submitted(rep)
    ok(act(officer, s, "start_review"))
    assert act(officer2, s, "start_review").status_code == 409


def test_search_filters_and_pages(rep, officer):
    for n in range(3):
        submitted(rep, title=f"Fix 100% of_drain {n}", neighbourhood_id=n % 2 + 1)
    submitted(rep, title="Lamp")
    assert ok(officer.get("/api/requests", params={"q": "100% of_d"}))["total"] == 3
    assert ok(officer.get("/api/requests", params={"q": "100%%"}))["total"] == 0
    assert ok(officer.get("/api/requests", params={"neighbourhood_id": 2}))["total"] == 1
    page = ok(officer.get("/api/requests", params={"size": 3, "page": 2}))
    assert page["total"] == 4 and len(page["items"]) == 1
    assert officer.get("/api/requests", params={"status": "nonsense"}).status_code == 422


def test_representative_never_sees_scores(rep, officer):
    r = scored(rep, officer)
    seen = ok(rep.get(f"/api/requests/{r['id']}"))
    assert "priority" not in seen and "confirmed" not in seen
    assert all("80.50" not in e["note"] for e in seen["events"])


@pytest.mark.parametrize("table", ["request_events", "priority_assessments"])
def test_database_refuses_to_change_history(rep, officer, table):
    scored(rep, officer)
    for sql in (f"DELETE FROM {table}", f"UPDATE {table} SET id = id"):
        with SessionLocal() as db, pytest.raises(DBAPIError, match="permanent"):
            db.execute(text(sql))


