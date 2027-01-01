from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError, field_error, not_found
from app.models import AiOpinion, Neighbourhood, PriorityAssessment, PriorityOverride, Request, ScoringVersion, Status
from app.routes.requests import COMMON_SORTS, CommonSort, matches, summary
from app.security import CurrentUser, officer
from app.services import ai, scoring
from app.services.lifecycle import clear_score, lock, move, record

AI_BATCH = 20  # Requests in one call when the AI model answers, so that no call takes minutes.

router = APIRouter(tags=["priorities"])


class Run(BaseModel):
    request_ids: list[int] = Field(min_length=1, max_length=500)


class Override(BaseModel):
    action: Literal["retain", "adjust", "reject"]
    value: Decimal | None = Field(None, ge=0, le=100, decimal_places=2)
    reason: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""


def weights(v: ScoringVersion) -> dict[str, int]:
    return {"urgency": v.urgency_weight, "impact": v.impact_weight, "need": v.need_weight,
            "feasibility": v.feasibility_weight}


def active_version(db: Session) -> ScoringVersion:
    v = db.scalar(select(ScoringVersion).where(ScoringVersion.active))
    if v is None:
        raise AppError(409, "no_scoring_version", "No scoring version is active. Ask an administrator to activate one.")
    return v


def inputs_of(r: Request) -> dict:
    return {
        "urgency": r.confirmed_urgency, "people": r.confirmed_people,
        "need_index": r.neighbourhood.need_index if r.neighbourhood else None, "feasibility": r.feasibility,
    }


def case_of(r: Request) -> ai.Case:
    return ai.Case(**inputs_of(r), category=r.category.name, title=r.title, description=r.description)


def score_request(
    db: Session, r: Request, version: ScoringVersion, officer_id: int, answer: ai.Answer | None = None,
    model: str | None = None, fallback: str | None = None,
) -> PriorityAssessment:
    """Save a new score for a locked request: the AI model's answer if there is one, otherwise the formula's.

    Earlier scores are kept.
    """
    inputs = inputs_of(r)
    result = scoring.calculate(inputs, weights(version))
    a = PriorityAssessment(
        request_id=r.id, scoring_version_id=version.id, inputs=inputs, input_hash=result.input_hash,
        factors=result.factors, score=result.score if answer is None else Decimal(answer.score),
        method="formula" if answer is None else "ai", ai_model=answer and model, ai_reason=answer and answer.reason,
        formula_score=result.score, fallback=fallback, officer_id=officer_id,
    )
    db.add(a)
    db.flush()
    note = f"{a.score:.2f} using {model if answer else version.name}"
    if r.status == Status.validated:
        move(db, r, Status.decision_pending, officer_id, "scored", note)
    else:
        r.version += 1
        record(db, r, officer_id, "rescored", note, r.status)
    r.current_assessment_id, r.priority = a.id, a.score
    return a


@router.post("/priority-runs")
def run(body: Run, user: CurrentUser = Depends(officer), db: Session = Depends(get_db)):
    ids = sorted(set(body.request_ids))
    wanted = ai.sets_score(db)
    connection = ai.connect(db) if wanted and ai.ready_model(db) else None
    cases, answers = {}, {}
    if connection:
        if len(ids) > AI_BATCH:
            raise field_error("request_ids", f"The AI model can score {AI_BATCH} requests at a time.")
        rows = db.scalars(select(Request).where(
            Request.id.in_(ids), Request.status.in_([Status.validated, Status.decision_pending])
        ))
        cases = {r.id: case_of(r) for r in rows if None not in inputs_of(r).values()}
        # Nothing is locked, and the database connection is given back, while waiting for the model.
        db.close()
        answers = dict(zip(cases, ai.ask_all(connection, list(cases.values())), strict=True))

    version = active_version(db)
    scored, skipped = [], []
    for request_id in ids:
        r = lock(db, request_id)
        if r.status not in (Status.validated, Status.decision_pending):
            skipped.append({"reference": r.reference, "reason": "Only validated requests can be scored."})
            continue
        answer, fallback = answers.get(request_id), None
        if request_id in cases and cases[request_id] != case_of(r):
            skipped.append({"reference": r.reference, "reason": "It changed while the AI model was reading it. Score it again."})
            continue
        if isinstance(answer, AppError):
            answer, fallback = None, answer.message
        elif wanted and not connection:
            fallback = "No AI model was connected."
        if fallback and r.current_assessment_id:
            # A failed call must not replace a score that is already there, or remove an officer's adjustment.
            current = db.get(PriorityAssessment, r.current_assessment_id)
            if connection or current.method == "ai":
                skipped.append({"reference": r.reference, "reason": f"{fallback} The earlier score was kept."})
                continue
        try:
            a = score_request(db, r, version, user.id, answer, connection and connection.model, fallback)
        except scoring.MissingInputs as problem:
            skipped.append({"reference": r.reference, "reason": str(problem)})
            continue
        scored.append({"request_id": r.id, "reference": r.reference, "score": a.score, "fallback": a.fallback})
    db.commit()
    return {"scored": scored, "skipped": skipped, "version": connection.model if connection else version.name}


class AskAi(BaseModel):
    assessment_ids: list[int] = Field(min_length=1, max_length=AI_BATCH)


@router.post("/ai-opinions")
def ask_ai(body: AskAi, user: CurrentUser = Depends(officer), db: Session = Depends(get_db)):
    """Ask the language model about scores in use. This never changes a score, a priority or a status."""
    connection = ai.connect(db)
    rows = db.execute(
        select(PriorityAssessment, Request).join(Request, Request.current_assessment_id == PriorityAssessment.id)
        .where(PriorityAssessment.id.in_(set(body.assessment_ids)), Request.status == Status.decision_pending)
        .order_by(PriorityAssessment.id)
    ).all()
    if not rows:
        raise AppError(409, "changed", "These scores are no longer in use. Load the latest scores and try again.")
    cases = [
        (a.id, r.reference, case_of(r))
        for a, r in rows
    ]
    db.close()  # Give the database connection back while waiting for the model.

    answers = ai.ask_all(connection, [case for _, _, case in cases])
    failed = []
    for (assessment_id, reference, _), answer in zip(cases, answers, strict=True):
        if isinstance(answer, AppError):
            failed.append({"reference": reference, "reason": answer.message})
            continue
        db.add(AiOpinion(
            assessment_id=assessment_id, model=connection.model, score=answer.score, reason=answer.reason,
            text_sent=connection.send_text, officer_id=user.id,
        ))
    if len(failed) == len(cases):
        raise next(a for a in answers if isinstance(a, AppError))
    db.commit()
    return {"answered": len(cases) - len(failed), "failed": failed}


def opinion_json(o: AiOpinion) -> dict:
    return {"score": o.score, "reason": o.reason, "model": o.model, "text_sent": o.text_sent, "at": o.at}


def override_json(o: PriorityOverride) -> dict:
    return {"id": o.id, "action": o.action, "original_value": o.original_value, "new_value": o.new_value,
            "reason": o.reason, "officer": o.officer.name, "at": o.at}


def assessment_json(a: PriorityAssessment) -> dict:
    return {
        "id": a.id, "score": a.score, "factors": a.factors, "version": a.scored_with, "at": a.at,
        "input_hash": a.input_hash, "method": a.method, "fallback": a.fallback,
        "formula_version": a.scoring_version.name, "formula_score": a.score if a.method == "formula" else a.formula_score,
        "explanation": a.ai_reason if a.method == "ai" else scoring.explain(a.score, a.factors),
    }


def outdated(db: Session, version: ScoringVersion) -> ColumnElement[bool]:
    """Scores that would be made differently now. Expects assessments joined to requests and neighbourhoods."""
    now = func.jsonb_build_object(
        "urgency", Request.confirmed_urgency, "people", Request.confirmed_people,
        "need_index", Neighbourhood.need_index, "feasibility", Request.feasibility,
    )
    a = PriorityAssessment
    if not ai.sets_score(db):
        return or_(a.method != "formula", a.scoring_version_id != version.id, a.inputs != now)
    model = ai.ready_model(db)
    if model is None:
        # AI scores stay valid while the connection is missing.
        return or_((a.method == "formula") & (a.scoring_version_id != version.id), a.inputs != now)
    return or_(a.method != "ai", a.ai_model != model, a.inputs != now)


PRIORITY_SORTS = COMMON_SORTS | {
    "priority": (Request.priority.desc(), Request.id), "priority_low": (Request.priority, Request.id.desc()),
}


@router.get("/priorities")
def ranked(
    q: Annotated[str, Query(max_length=100)] = "",
    sort: CommonSort | Literal["priority", "priority_low"] = "priority",
    neighbourhood_id: int | None = None, category_id: int | None = None,
    page: Annotated[int, Query(ge=1, le=100_000)] = 1, size: Annotated[int, Query(ge=1, le=100)] = 20,
    _: CurrentUser = Depends(officer), db: Session = Depends(get_db),
):
    where = [Request.status == Status.decision_pending, Request.current_assessment_id.is_not(None)]
    # The rank counts every scored request, so searching, filtering or sorting never changes it.
    places = select(
        Request.id, func.row_number().over(order_by=(Request.priority.desc(), Request.id)).label("rank")
    ).where(*where).subquery()
    if q.strip():
        where.append(matches(q))
    if neighbourhood_id is not None:
        where.append(Request.neighbourhood_id == neighbourhood_id)
    if category_id is not None:
        where.append(Request.category_id == category_id)
    total = db.scalar(select(func.count()).select_from(Request).where(*where))
    found = db.execute(
        select(Request, places.c.rank).join(places, places.c.id == Request.id).where(*where)
        .order_by(*PRIORITY_SORTS[sort]).limit(size).offset((page - 1) * size)
    ).all()
    rows = [r for r, _ in found]
    ids = [r.current_assessment_id for r in rows]
    assessments = {a.id: a for a in db.scalars(select(PriorityAssessment).where(PriorityAssessment.id.in_(ids)))}
    latest = {
        o.assessment_id: o
        for o in db.scalars(
            select(PriorityOverride).where(PriorityOverride.assessment_id.in_(ids)).order_by(PriorityOverride.id)
        )
    }
    # Later rows replace earlier ones, so each score keeps its newest opinion.
    opinions = {
        o.assessment_id: o
        for o in db.scalars(select(AiOpinion).where(AiOpinion.assessment_id.in_(ids)).order_by(AiOpinion.id))
    }
    active = active_version(db)
    old = db.scalars(
        select(Request.id).join(PriorityAssessment, PriorityAssessment.id == Request.current_assessment_id)
        .join(Neighbourhood, Neighbourhood.id == Request.neighbourhood_id)
        .where(Request.status == Status.decision_pending, outdated(db, active)).order_by(Request.id)
    ).all()
    outdated_ids = set(old)
    items = []
    for r, rank in found:
        a = assessments[r.current_assessment_id]
        o = latest.get(a.id)
        items.append(summary(r) | {
            "description": r.description, "rank": rank, "priority": r.priority, "assessment": assessment_json(a),
            "override": o and override_json(o),
            "ai_opinion": opinion_json(opinions[a.id]) if a.id in opinions else None,
            "out_of_date": r.id in outdated_ids,
        })
    waiting = db.scalars(select(Request.id).where(Request.status == Status.validated).order_by(Request.id).limit(500))
    return {"items": items, "total": total, "page": page, "size": size, "active_version": active.name,
            "waiting_ids": waiting.all(), "outdated_ids": old[:500],
            "ai_model": ai.ready_model(db), "score_with": "ai" if ai.sets_score(db) else "formula"}


@router.get("/requests/{request_id}/priority-history")
def history(request_id: int, _: CurrentUser = Depends(officer), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(PriorityAssessment).where(PriorityAssessment.request_id == request_id)
        .order_by(PriorityAssessment.id.desc())
    ).all()
    overrides: dict[int, list] = {}
    for o in db.scalars(
        select(PriorityOverride).where(PriorityOverride.assessment_id.in_([a.id for a in rows]))
        .order_by(PriorityOverride.id)
    ):
        overrides.setdefault(o.assessment_id, []).append(override_json(o))
    return [assessment_json(a) | {"overrides": overrides.get(a.id, [])} for a in rows]


@router.post("/assessments/{assessment_id}/override")
def override(
    assessment_id: int, body: Override, user: CurrentUser = Depends(officer), db: Session = Depends(get_db)
):
    if not body.reason:
        raise field_error("reason", "Enter a reason. It is kept in the history.")
    if body.action == "adjust" and body.value is None:
        raise field_error("value", "Enter a priority from 0 to 100.")
    a = db.get(PriorityAssessment, assessment_id)
    if a is None:
        raise not_found("score")
    r = lock(db, a.request_id)
    if r.status != Status.decision_pending or r.current_assessment_id != a.id:
        raise AppError(409, "changed", "This score is no longer in use. Load the latest scores and try again.")
    value = {"retain": a.score, "adjust": body.value, "reject": None}[body.action]
    db.add(PriorityOverride(
        assessment_id=a.id, action=body.action, original_value=a.score, new_value=value, reason=body.reason,
        officer_id=user.id,
    ))
    if body.action == "reject":
        move(db, r, Status.validated, user.id, "recommendation_rejected", body.reason)
        clear_score(r)
    else:
        r.priority = value
        r.version += 1
        event = "priority_retained" if body.action == "retain" else "priority_adjusted"
        note = body.reason if body.action == "retain" else f"{a.score:.2f} changed to {value:.2f}. {body.reason}"
        record(db, r, user.id, event, note, r.status)
    db.commit()
    return {"status": r.status, "priority": r.priority}
