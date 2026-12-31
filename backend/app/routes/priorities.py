from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError, field_error, not_found
from app.models import AiOpinion, PriorityAssessment, PriorityOverride, Request, ScoringVersion, Status
from app.routes.requests import summary
from app.security import CurrentUser, officer
from app.services import ai, scoring
from app.services.lifecycle import clear_score, lock, move, record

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


def score_request(db: Session, r: Request, version: ScoringVersion, officer_id: int) -> PriorityAssessment:
    """Save a new score for a locked request. Earlier scores are kept."""
    inputs = inputs_of(r)
    result = scoring.calculate(inputs, weights(version))
    a = PriorityAssessment(
        request_id=r.id, scoring_version_id=version.id, inputs=inputs, input_hash=result.input_hash,
        factors=result.factors, score=result.score, officer_id=officer_id,
    )
    db.add(a)
    db.flush()
    note = f"{result.score:.2f} using {version.name}"
    if r.status == Status.validated:
        move(db, r, Status.decision_pending, officer_id, "scored", note)
    else:
        r.version += 1
        record(db, r, officer_id, "rescored", note, r.status)
    r.current_assessment_id, r.priority = a.id, result.score
    return a


@router.post("/priority-runs")
def run(body: Run, user: CurrentUser = Depends(officer), db: Session = Depends(get_db)):
    version = active_version(db)
    scored, skipped = [], []
    for request_id in sorted(set(body.request_ids)):
        r = lock(db, request_id)
        if r.status not in (Status.validated, Status.decision_pending):
            skipped.append({"reference": r.reference, "reason": "Only validated requests can be scored."})
            continue
        try:
            a = score_request(db, r, version, user.id)
        except scoring.MissingInputs as problem:
            skipped.append({"reference": r.reference, "reason": str(problem)})
            continue
        scored.append({"request_id": r.id, "reference": r.reference, "score": a.score})
    db.commit()
    return {"scored": scored, "skipped": skipped, "version": version.name}


class AskAi(BaseModel):
    assessment_ids: list[int] = Field(min_length=1, max_length=20)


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
        (a.id, r.reference, ai.Case(**a.inputs, category=r.category.name, title=r.title, description=r.description))
        for a, r in rows
    ]
    db.close()  # Give the database connection back while waiting for the model.

    def one(case: ai.Case):
        try:
            return ai.ask(connection, case)
        except AppError as problem:
            return problem

    with ThreadPoolExecutor(5) as pool:
        answers = list(pool.map(one, [case for _, _, case in cases]))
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
        "id": a.id, "score": a.score, "factors": a.factors, "version": a.scoring_version.name, "at": a.at,
        "input_hash": a.input_hash, "explanation": scoring.explain(a.score, a.factors),
    }


@router.get("/priorities")
def ranked(
    neighbourhood_id: int | None = None, category_id: int | None = None,
    page: Annotated[int, Query(ge=1, le=100_000)] = 1, size: Annotated[int, Query(ge=1, le=100)] = 20,
    _: CurrentUser = Depends(officer), db: Session = Depends(get_db),
):
    where = [Request.status == Status.decision_pending, Request.current_assessment_id.is_not(None)]
    if neighbourhood_id is not None:
        where.append(Request.neighbourhood_id == neighbourhood_id)
    if category_id is not None:
        where.append(Request.category_id == category_id)
    total = db.scalar(select(func.count()).select_from(Request).where(*where))
    rows = db.scalars(
        select(Request).where(*where).order_by(Request.priority.desc(), Request.id)
        .limit(size).offset((page - 1) * size)
    ).all()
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
    items = []
    for rank, r in enumerate(rows, (page - 1) * size + 1):
        a = assessments[r.current_assessment_id]
        o = latest.get(a.id)
        items.append(summary(r) | {
            "rank": rank, "priority": r.priority, "assessment": assessment_json(a),
            "override": o and override_json(o),
            "ai_opinion": opinion_json(opinions[a.id]) if a.id in opinions else None,
            "out_of_date": a.scoring_version_id != active.id or a.inputs != inputs_of(r),
        })
    waiting = db.scalars(select(Request.id).where(Request.status == Status.validated).order_by(Request.id).limit(500))
    return {"items": items, "total": total, "page": page, "size": size, "active_version": active.name,
            "waiting_ids": waiting.all(), "ai_model": ai.ready_model(db)}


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
