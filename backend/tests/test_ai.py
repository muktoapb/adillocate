"""The language model is replaced by a stand-in here. No test sends anything outside."""

import json
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy import text

from app.db import SessionLocal
from app.models import AiSettings
from app.services import ai
from tests.conftest import ok, scenario, scored, validated

KEY = "sk-or-v1-0123456789abcdefWXYZ"
URL = "/api/admin/ai-settings"


class Service:
    """Stands in for OpenRouter and remembers what it was sent."""

    def __init__(self, content='{"score": 82, "reason": "Homes flood."}', status=200, body=None):
        self.content, self.status, self.body, self.sent = content, status, body, []

    def __call__(self, method, url, **options):
        self.sent.append(options)
        if isinstance(self.content, Exception):
            raise self.content
        return httpx.Response(self.status, json=self.body or {"choices": [{"message": {"content": self.content}}]})


@pytest.fixture
def service():
    s = Service()
    with patch.object(ai.httpx, "request", s):
        yield s


def save(admin, **fields):
    return admin.put(URL, json={"model": ai.DEFAULT_MODEL, "send_text": True, "score_with": "formula"} | fields)


def item(officer):
    return ok(officer.get("/api/priorities"))["items"][0]


def ask(officer, *ids):
    return officer.post("/api/ai-opinions", json={"assessment_ids": ids})


def test_only_administrators_reach_the_settings(rep, officer, anon):
    for c, status in ((anon, 401), (rep, 403), (officer, 403)):
        assert [c.get(URL).status_code, save(c).status_code, c.get(URL + "/models").status_code,
                c.post(URL + "/test").status_code] == [status] * 4
    assert ask(rep, 1).status_code == 403


def test_key_is_never_shown_or_stored_in_plain_text(admin):
    assert ok(admin.get(URL)) | {"suggested": 0} == {
        "has_key": False, "key_end": None, "key_unreadable": False, "model": ai.DEFAULT_MODEL, "send_text": True,
        "score_with": "ai", "suggested": 0}
    r = save(admin, api_key=f"  {KEY} ")
    assert ok(r)["key_end"] == "WXYZ"
    events = admin.get("/api/admin/events")
    assert ok(events)["items"][0]["new"]["api_key"] == "added"
    with SessionLocal() as db:
        stored = db.get(AiSettings, 1).api_key
    for shown in (r.text, admin.get(URL).text, events.text, stored):
        assert KEY not in shown
    # Saving without a key keeps it, and a key from another server password counts as missing.
    assert ok(save(admin, model="other/model"))["has_key"]
    with patch.object(ai.settings, "database_url", "postgresql+psycopg://a:changed@db/x"):
        now = ok(admin.get(URL))
        assert not now["has_key"] and now["key_unreadable"]
    assert not ok(save(admin, remove_key=True))["has_key"]


@pytest.mark.parametrize("fields,field", [
    ({"model": "deepseek"}, "model"), ({"model": "a/b c"}, "model"), ({"model": ""}, "model"),
    ({"api_key": "short"}, "api_key"), ({"api_key": "sk-or-v1-0123456789\nX-Other: 1"}, "api_key")])
def test_bad_settings_are_refused(admin, fields, field):
    r = save(admin, **fields)
    assert r.status_code == 422 and field in r.json()["error"]["fields"]


def test_opinion_is_kept_beside_the_score_and_changes_nothing(rep, officer, admin, service):
    scored(rep, officer)
    before = item(officer)
    assert before["ai_opinion"] is None and before["assessment"]["fallback"] == "No AI model was connected."
    assert ok(officer.get("/api/priorities"))["ai_model"] is None
    assert ask(officer, before["assessment"]["id"]).json()["error"]["code"] == "ai_not_set_up"
    ok(save(admin, api_key=KEY))
    assert ok(officer.get("/api/priorities"))["ai_model"] == ai.DEFAULT_MODEL
    assert ok(ask(officer, before["assessment"]["id"])) == {"answered": 1, "failed": []}
    after = item(officer)
    assert after["ai_opinion"]["score"] == 82 and after["ai_opinion"]["reason"] == "Homes flood."
    assert after | {"ai_opinion": None} == before
    with SessionLocal() as db, pytest.raises(Exception, match="permanent"):
        db.execute(text("UPDATE ai_opinions SET score = 1"))


@pytest.mark.parametrize("send_text", [True, False])
def test_only_the_needed_facts_are_sent(rep, officer, admin, service, send_text):
    scored(rep, officer)
    ok(save(admin, api_key=KEY, send_text=send_text))
    ok(ask(officer, item(officer)["assessment"]["id"]))
    body = service.sent[0]["json"]
    facts = json.loads(body["messages"][1]["content"])
    expected = {"category": "Drainage", "urgency": 5, "people_affected": 900, "area_need_index": 62, "feasibility": 4}
    assert facts == expected | ({"title": "Drainage repair", "description": "Water enters homes."} if send_text else {})
    assert body["provider"] == {"require_parameters": True, "data_collection": "deny"}
    assert service.sent[0]["headers"]["Authorization"] == f"Bearer {KEY}"


@pytest.mark.parametrize("change,words", [
    ({"status": 401, "body": {"error": {"code": 401}}}, "did not accept the key"),
    ({"status": 402, "body": {"error": {"code": 402}}}, "no credit"),
    ({"status": 503, "body": {"error": {"code": 503}}}, "Choose another model"),
    ({"body": {"error": {"code": 429}}}, "Wait a minute"),
    ({"content": httpx.ReadTimeout("slow")}, "did not answer"),
    ({"content": '{"score": 140, "reason": "x"}'}, "cannot use"),
    ({"content": "I think 80"}, "cannot use"), ({"content": None}, "cannot use")])
def test_failures_are_explained_and_save_nothing(rep, officer, admin, service, change, words):
    scored(rep, officer)
    ok(save(admin, api_key=KEY))
    for k, v in change.items():
        setattr(service, k, v)
    r = ask(officer, item(officer)["assessment"]["id"])
    assert r.status_code == 502 and words in r.json()["error"]["message"]
    assert item(officer)["ai_opinion"] is None
    assert words in admin.post(URL + "/test").json()["error"]["message"]


def test_one_failure_does_not_lose_the_other_answers(rep, officer, admin, service):
    scored(rep, officer)
    scored(rep, officer, title="Broken")
    ok(save(admin, api_key=KEY))
    good = service.__call__

    def some(method, url, **options):
        if "Broken" in options["json"]["messages"][1]["content"]:
            raise httpx.ReadTimeout("slow")
        return good(method, url, **options)

    ids = [i["assessment"]["id"] for i in ok(officer.get("/api/priorities"))["items"]]
    with patch.object(ai.httpx, "request", some):
        result = ok(ask(officer, *ids))
    assert result["answered"] == 1 and len(result["failed"]) == 1


def test_model_list_and_check(admin, service):
    service.body = {"data": [
        {"id": "z/last", "name": "Zed", "supported_parameters": ["structured_outputs"]},
        {"id": "a/first", "name": "Alpha", "supported_parameters": ["structured_outputs", "tools"]},
        {"id": "b/no-format", "name": "Beta", "supported_parameters": ["tools"]}]}
    assert [m["id"] for m in ok(admin.get(URL + "/models"))] == ["a/first", "z/last"]
    service.body = None
    ok(save(admin, api_key=KEY))
    assert ok(admin.post(URL + "/test"))["score"] == 82


def run(officer, *ids):
    return ok(officer.post("/api/priority-runs", json={"request_ids": ids}))


def test_ai_sets_the_score_once(rep, officer, admin, service):
    ok(save(admin, api_key=KEY, score_with="ai"))
    r = scored(rep, officer)
    assert r["score"] == 82 and r["priority"] == 82
    i = item(officer)
    a = i["assessment"]
    assert (a["method"], a["version"], a["explanation"], a["formula_score"], a["fallback"]) == (
        "ai", ai.DEFAULT_MODEL, "Homes flood.", 80.5, None)
    assert not i["out_of_date"] and len(service.sent) == 1
    # Looking again asks nothing and changes nothing. Only the budget sees the AI score.
    assert item(officer) == i and len(service.sent) == 1
    s = scenario(officer, budget=12_000_000)
    assert s["options"][0]["scoring_versions"] == [ai.DEFAULT_MODEL]
    assert s["options"][0]["total_priority"] == 82


def test_changing_method_or_model_marks_scores(rep, officer, admin, service):
    r = scored(rep, officer)
    assert not item(officer)["out_of_date"]
    ok(save(admin, api_key=KEY, score_with="ai"))
    assert ok(officer.get("/api/priorities"))["outdated_ids"] == [r["id"]]
    assert run(officer, r["id"])["scored"][0]["score"] == 82
    ok(save(admin, model="other/model", score_with="ai"))
    assert item(officer)["out_of_date"]
    ok(save(admin, score_with="formula"))
    assert item(officer)["out_of_date"]
    assert run(officer, r["id"])["scored"][0]["score"] == 80.5
    assert not item(officer)["out_of_date"]
    # A missing key alone does not make AI scores wrong, and scoring again keeps them.
    ok(save(admin, score_with="ai"))
    run(officer, r["id"])
    ok(save(admin, score_with="ai", remove_key=True))
    assert not item(officer)["out_of_date"]
    result = run(officer, r["id"])
    assert not result["scored"] and "earlier score was kept" in result["skipped"][0]["reason"]
    assert item(officer)["priority"] == 82


def test_formula_steps_in_with_a_label(rep, officer, admin, service):
    ok(save(admin, api_key=KEY, score_with="ai"))
    service.content = httpx.ReadTimeout("slow")
    r = scored(rep, officer)
    i = item(officer)
    assert r["score"] == 80.5 and i["assessment"]["method"] == "formula"
    assert "did not answer" in i["assessment"]["fallback"] and i["out_of_date"]
    # Failing again keeps the score and an officer's adjustment.
    ok(officer.post(f"/api/assessments/{i['assessment']['id']}/override",
                    json={"action": "adjust", "value": 90, "reason": "x"}))
    assert not run(officer, r["id"])["scored"] and item(officer)["priority"] == 90
    service.content = '{"score": 40, "reason": "It can wait."}'
    assert run(officer, r["id"])["scored"][0]["score"] == 40


def test_a_change_during_the_question_is_not_scored(rep, officer, admin, service):
    ok(save(admin, api_key=KEY, score_with="ai"))
    r = validated(rep, officer)

    def slow(*args, **options):
        with SessionLocal() as db:
            db.execute(text("UPDATE neighbourhoods SET need_index = 5"))
            db.commit()
        return service(*args, **options)

    with patch.object(ai.httpx, "request", slow):
        result = run(officer, r["id"])
    assert not result["scored"] and "changed while" in result["skipped"][0]["reason"]
    assert officer.post("/api/priority-runs", json={"request_ids": list(range(1, 22))}).status_code == 422
