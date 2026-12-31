from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field, StringConstraints, field_validator
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.db import get_db
from app.errors import AppError, not_found
from app.models import (
    AllocationDecision, AllocationScenario, PriorityAssessment, Request, ScenarioGroup, ScenarioSelection,
    ScoringVersion, Status,
)
from app.security import CurrentUser, officer
from app.services import scenarios as engine
from app.services.lifecycle import move

router = APIRouter(tags=["scenarios"])
Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class Create(BaseModel):
    budget_sen: int = Field(gt=0, le=10**13)
    policies: list[Literal["urgent_first", "balanced"]] = Field(min_length=1, max_length=2)
    area_limit_pct: int = Field(40, ge=1, le=100)
    request_ids: list[int] | None = Field(None, max_length=1000)

    @field_validator("policies")
    @classmethod
    def distinct(cls, value):
        if len(set(value)) != len(value):
            raise ValueError("Choose each policy once.")
        return value


class Decline(BaseModel):
    request_id: int
    reason: Reason


class Approve(BaseModel):
    reason: Reason
    rejected: list[Decline] = Field(default_factory=list, max_length=1000)


def eligible():
    return select(Request).where(
        Request.status == Status.decision_pending, Request.current_assessment_id.is_not(None),
        Request.priority.is_not(None),
    )


def run_json(group: ScenarioGroup) -> dict:
    """Every option from one run, side by side."""
    options, requests = [], {}
    for s in group.scenarios:
        areas: dict[str, int] = {}
        for x in s.selections:
            requests[x.request_id] = {
                "id": x.request_id, "reference": x.request.reference, "title": x.request.title,
                "neighbourhood": x.request.neighbourhood.name, "category": x.request.category.name,
                "cost_sen": x.cost_sen, "priority": x.priority, "urgency": x.urgency,
            }
            if x.selected:
                areas[x.request.neighbourhood.name] = areas.get(x.request.neighbourhood.name, 0) + x.cost_sen
        options.append({
            "id": s.id, "policy": s.policy, "area_limit_pct": s.area_limit_pct, "status": s.status,
            "total_cost_sen": s.total_cost_sen, "unspent_sen": group.budget_sen - s.total_cost_sen,
            "total_priority": s.total_priority, "funded_count": s.funded_count,
            "scoring_versions": s.scoring_versions,
            "selected_ids": [x.request_id for x in s.selections if x.selected],
            "not_selected": {x.request_id: x.reason_not_selected for x in s.selections if not x.selected},
            "areas": [
                {"name": n, "cost_sen": c, "pct_of_budget": round(c * 100 / group.budget_sen, 1)}
                for n, c in sorted(areas.items(), key=lambda p: (-p[1], p[0]))
            ],
            "approved_by": s.approver.name if s.approver else None, "approved_at": s.approved_at,
            "approval_reason": s.approval_reason,
        })
    return {
        "id": group.scenarios[0].id, "budget_sen": group.budget_sen, "at": group.at, "officer": group.officer.name,
        "options": options, "requests": sorted(requests.values(), key=lambda r: (-r["priority"], r["id"])),
    }


def load_group(db: Session, group_id: int) -> ScenarioGroup:
    return db.scalar(
        select(ScenarioGroup).where(ScenarioGroup.id == group_id)
        .options(
            selectinload(ScenarioGroup.scenarios).selectinload(AllocationScenario.selections)
            .joinedload(ScenarioSelection.request)
        )
        .execution_options(populate_existing=True)
    )


@router.get("/scenarios/eligible")
def eligible_requests(_: CurrentUser = Depends(officer), db: Session = Depends(get_db)):
    rows = db.scalars(eligible().order_by(Request.priority.desc(), Request.id).limit(1000)).all()
    return {
        "total": db.scalar(select(func.count()).select_from(eligible().subquery())),
        "items": [
            {"id": r.id, "reference": r.reference, "title": r.title, "neighbourhood": r.neighbourhood.name,
             "cost_sen": r.confirmed_cost_sen, "priority": r.priority}
            for r in rows
        ],
    }


@router.post("/scenarios", status_code=201)
def create(body: Create, user: CurrentUser = Depends(officer), db: Session = Depends(get_db)):
    query = eligible().order_by(Request.id)
    if body.request_ids is not None:
        query = query.where(Request.id.in_(body.request_ids))
    rows = db.scalars(query).all()
    if not rows:
        raise AppError(409, "nothing_eligible", "No requests are ready. Validate and score some requests first.")
    if body.request_ids is not None and len(rows) != len(set(body.request_ids)):
        raise AppError(409, "changed", "Some chosen requests are no longer ready for a decision. Choose again.")
    items = [
        engine.Item(r.id, r.reference, r.neighbourhood_id, r.confirmed_urgency, r.confirmed_cost_sen,
                    int(r.priority * 100))
        for r in rows
    ]
    by_id = {r.id: r for r in rows}
    scored_with = case((PriorityAssessment.method == "ai", PriorityAssessment.ai_model), else_=ScoringVersion.name)
    versions = sorted(db.scalars(
        select(scored_with).distinct().select_from(PriorityAssessment)
        .join(ScoringVersion, PriorityAssessment.scoring_version_id == ScoringVersion.id)
        .where(PriorityAssessment.id.in_([r.current_assessment_id for r in rows]))
    ))
    db.rollback()  # Give the connection back while the optimiser works.

    plans = []
    for policy in body.policies:
        try:
            if policy == "urgent_first":
                limit, plan = None, engine.urgent_first(items, body.budget_sen)
            else:
                limit = body.area_limit_pct
                plan = engine.balanced(items, body.budget_sen, limit, settings.scenario_time_limit_seconds)
        except engine.TooSlow:
            raise AppError(
                422, "too_slow",
                "This took longer than 10 seconds, so nothing was saved. Choose fewer requests and run it again.",
            ) from None
        engine.check(items, plan, body.budget_sen, limit and engine.area_cap(body.budget_sen, limit))
        plans.append((policy, limit, plan))

    group = ScenarioGroup(budget_sen=body.budget_sen, officer_id=user.id)
    for policy, limit, plan in plans:
        chosen = set(plan.selected)
        group.scenarios.append(AllocationScenario(
            policy=policy, area_limit_pct=limit, scoring_versions=versions,
            total_cost_sen=sum(i.cost for i in items if i.id in chosen),
            total_priority=Decimal(sum(i.priority for i in items if i.id in chosen)) / 100,
            funded_count=len(chosen),
            selections=[
                ScenarioSelection(
                    request_id=i.id, assessment_id=by_id[i.id].current_assessment_id, selected=i.id in chosen,
                    cost_sen=i.cost, priority=by_id[i.id].priority, urgency=i.urgency,
                    reason_not_selected=plan.reasons.get(i.id),
                )
                for i in items
            ],
        ))
    db.add(group)
    db.commit()
    return run_json(load_group(db, group.id))


@router.get("/scenarios")
def list_runs(
    page: Annotated[int, Query(ge=1, le=100_000)] = 1, size: Annotated[int, Query(ge=1, le=100)] = 20,
    _: CurrentUser = Depends(officer), db: Session = Depends(get_db),
):
    groups = db.scalars(
        select(ScenarioGroup).options(selectinload(ScenarioGroup.scenarios), selectinload(ScenarioGroup.officer))
        .order_by(ScenarioGroup.id.desc()).limit(size).offset((page - 1) * size)
    )
    return {
        "total": db.scalar(select(func.count()).select_from(ScenarioGroup)), "page": page, "size": size,
        "items": [
            {"id": g.scenarios[0].id, "budget_sen": g.budget_sen, "at": g.at, "officer": g.officer.name,
             "options": [{"policy": s.policy, "status": s.status, "funded_count": s.funded_count,
                          "total_cost_sen": s.total_cost_sen} for s in g.scenarios]}
            for g in groups
        ],
    }


@router.get("/scenarios/{scenario_id}")
def get_run(scenario_id: int, _: CurrentUser = Depends(officer), db: Session = Depends(get_db)):
    s = db.get(AllocationScenario, scenario_id)
    if s is None:
        raise not_found("scenario")
    return run_json(load_group(db, s.group_id))


@router.post("/scenarios/{scenario_id}/approve")
def approve(
    scenario_id: int, body: Approve, user: CurrentUser = Depends(officer), db: Session = Depends(get_db)
):
    scenario = db.get(AllocationScenario, scenario_id)
    if scenario is None:
        raise not_found("scenario")
    # Lock the run, then the requests in a fixed order, so two approvals wait for each other.
    db.scalar(select(ScenarioGroup).where(ScenarioGroup.id == scenario.group_id).with_for_update())
    siblings = db.scalars(
        select(AllocationScenario).where(AllocationScenario.group_id == scenario.group_id)
        .execution_options(populate_existing=True)
    ).all()
    if any(s.status == "approved" for s in siblings):
        raise AppError(409, "already_decided", "An option from this run has already been approved.")
    if scenario.funded_count == 0:
        raise AppError(409, "nothing_selected", "This option funds nothing, so there is nothing to approve.")
    selections = {x.request_id: x for x in scenario.selections}
    locked = db.scalars(
        select(Request).where(Request.id.in_(selections)).order_by(Request.id).with_for_update(of=Request)
        .execution_options(populate_existing=True)
    ).all()
    for r in locked:
        x = selections[r.id]
        if (
            r.status != Status.decision_pending or r.current_assessment_id != x.assessment_id
            or r.priority != x.priority or r.confirmed_cost_sen != x.cost_sen
        ):
            raise AppError(
                409, "changed",
                f"{r.reference} has changed since this scenario was run. Nothing was approved. Run the scenario again.",
            )
    declined = {d.request_id: d.reason for d in body.rejected}
    if any(i not in selections or selections[i].selected for i in declined):
        raise AppError(422, "invalid", "Only requests that were not selected can be rejected.")
    if sum(x.cost_sen for x in selections.values() if x.selected) > scenario.group.budget_sen:
        raise AppError(409, "over_budget", "This option is over budget and cannot be approved.")

    now = datetime.now(UTC)
    for r in locked:
        if selections[r.id].selected:
            outcome, event, reason = Status.approved, "approved", body.reason
        elif r.id in declined:
            outcome, event, reason = Status.rejected, "declined", declined[r.id]
        else:
            outcome, event, reason = Status.deferred, "deferred", body.reason
        db.add(AllocationDecision(
            scenario_id=scenario.id, request_id=r.id, officer_id=user.id, outcome=outcome,
            cost_sen=selections[r.id].cost_sen, reason=reason,
        ))
        move(db, r, outcome, user.id, event, reason)
    for s in siblings:
        s.status = "approved" if s.id == scenario.id else "not_chosen"
    scenario.approved_by, scenario.approved_at, scenario.approval_reason = user.id, now, body.reason
    db.commit()
    return run_json(load_group(db, scenario.group_id))
