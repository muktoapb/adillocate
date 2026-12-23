import csv
import io
from datetime import date, datetime, time, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.errors import not_found
from app.models import (
    AllocationDecision, AllocationScenario, Category, Neighbourhood, Request, ScenarioGroup, Status,
)
from app.security import CurrentUser, officer

router = APIRouter(tags=["reports"])
KL = ZoneInfo("Asia/Kuala_Lumpur")
NEED_GAP_INDEX = 60


def filters(neighbourhood_id, category_id, date_from: date | None, date_to: date | None) -> list:
    where = [Request.status != Status.draft]
    if neighbourhood_id is not None:
        where.append(Request.neighbourhood_id == neighbourhood_id)
    if category_id is not None:
        where.append(Request.category_id == category_id)
    if date_from:
        where.append(Request.submitted_at >= datetime.combine(date_from, time(), KL))
    if date_to:
        where.append(Request.submitted_at < datetime.combine(date_to + timedelta(days=1), time(), KL))
    return where


@router.get("/dashboard")
def dashboard(
    neighbourhood_id: int | None = None, category_id: int | None = None, date_from: date | None = None,
    date_to: date | None = None, _: CurrentUser = Depends(officer), db: Session = Depends(get_db),
):
    where = filters(neighbourhood_id, category_id, date_from, date_to)
    cost = func.coalesce(Request.confirmed_cost_sen, Request.cost_sen)
    funded = and_(AllocationDecision.request_id == Request.id, AllocationDecision.outcome == "approved")
    figures = (
        func.count(Request.id), func.coalesce(func.sum(cost), 0), func.count(AllocationDecision.id),
        func.coalesce(func.sum(AllocationDecision.cost_sen), 0),
    )
    count, requested, funded_count, approved = db.execute(
        select(*figures).select_from(Request).outerjoin(AllocationDecision, funded).where(*where)
    ).one()

    def breakdown(model, link, *extra):
        rows = db.execute(
            select(model.id, model.name, *extra, *figures).select_from(Request).join(model, link == model.id)
            .outerjoin(AllocationDecision, funded).where(*where).group_by(model.id).order_by(model.name)
        )
        return [
            {"id": x[0], "name": x[1], "requests": x[-4], "requested_sen": int(x[-3]), "funded": x[-2],
             "approved_sen": int(x[-1])} | ({"need_index": x[2]} if extra else {})
            for x in rows
        ]

    areas = breakdown(Neighbourhood, Request.neighbourhood_id, Neighbourhood.need_index)
    for a in areas:
        a["requested_pct"] = round(a["requested_sen"] * 100 / requested, 1) if requested else 0
        a["approved_pct"] = round(a["approved_sen"] * 100 / approved, 1) if approved else 0
        # Compared as exact whole numbers, not as rounded percentages.
        a["need_gap"] = bool(
            approved and a["need_index"] >= NEED_GAP_INDEX
            and a["approved_sen"] * requested < a["requested_sen"] * approved
        )
    statuses = db.execute(select(Request.status, func.count()).where(*where).group_by(Request.status)).all()
    return {
        "requests": count, "requested_sen": int(requested), "funded": funded_count, "approved_sen": int(approved),
        "statuses": dict(statuses), "neighbourhoods": areas, "categories": breakdown(Category, Request.category_id),
        "need_gap_rule": (
            f"Flagged when the need index is {NEED_GAP_INDEX} or more and the area's share of approved funding is "
            "lower than its share of requested funding. This is a prompt to look closer, not proof of unfairness."
        ),
    }


def _safe(value) -> str:
    """Stop a spreadsheet from running text that starts like a formula."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


@router.get("/reports/allocations")
def allocations(
    scenario_id: int | None = None, format: Literal["json", "csv"] = "json", _: CurrentUser = Depends(officer),
    db: Session = Depends(get_db),
):
    """One approved round, or every round when no scenario is given. Only committed decisions count."""
    rounds_query = (
        select(AllocationScenario).where(AllocationScenario.status == "approved")
        .options(selectinload(AllocationScenario.group).selectinload(ScenarioGroup.scenarios),
                 selectinload(AllocationScenario.approver))
        .order_by(AllocationScenario.approved_at.desc())
    )
    rounds = db.scalars(rounds_query).all()
    chosen = [s for s in rounds if scenario_id is None or s.id == scenario_id]
    if scenario_id is not None and not chosen:
        raise not_found("approved scenario")
    decisions = db.scalars(
        select(AllocationDecision).where(AllocationDecision.scenario_id.in_([s.id for s in chosen]))
        .options(selectinload(AllocationDecision.request), selectinload(AllocationDecision.officer))
        .order_by(AllocationDecision.outcome, AllocationDecision.request_id)
    ).all()
    rows = [
        {"scenario_id": d.scenario_id, "reference": d.request.reference, "title": d.request.title,
         "neighbourhood": d.request.neighbourhood.name, "category": d.request.category.name, "outcome": d.outcome,
         "cost_sen": d.cost_sen, "reason": d.reason, "officer": d.officer.name, "at": d.at}
        for d in decisions
    ]
    pending = db.scalars(select(Request).where(Request.status == Status.decision_pending).order_by(Request.id)).all()
    if format == "csv":
        out = io.StringIO()
        write = csv.writer(out)
        write.writerow(["Reference", "Title", "Neighbourhood", "Category", "Outcome", "Cost (RM)", "Reason",
                        "Decided at (Malaysia)", "Round"])
        for r in rows:
            write.writerow([
                _safe(r["reference"]), _safe(r["title"]), _safe(r["neighbourhood"]), _safe(r["category"]),
                r["outcome"].capitalize(), f"{r['cost_sen'] // 100}.{r['cost_sen'] % 100:02d}", _safe(r["reason"]),
                r["at"].astimezone(KL).strftime("%Y-%m-%d %H:%M"), r["scenario_id"],
            ])
        for r in pending:
            write.writerow([
                r.reference, _safe(r.title), _safe(r.neighbourhood.name), _safe(r.category.name), "Decision pending",
                f"{r.confirmed_cost_sen // 100}.{r.confirmed_cost_sen % 100:02d}", "", "", "",
            ])
        name = f"adillocate-allocations{f'-round-{scenario_id}' if scenario_id else ''}.csv"
        return Response("\ufeff" + out.getvalue(), media_type="text/csv; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="{name}"'})
    totals = {o: {"count": 0, "cost_sen": 0} for o in ("approved", "deferred", "rejected")}
    for r in rows:
        totals[r["outcome"]]["count"] += 1
        totals[r["outcome"]]["cost_sen"] += r["cost_sen"]
    totals["pending"] = {"count": len(pending), "cost_sen": sum(r.confirmed_cost_sen for r in pending)}
    return {
        "rounds": [
            {"id": s.id, "policy": s.policy, "budget_sen": s.group.budget_sen, "approved_sen": s.total_cost_sen,
             "approved_by": s.approver.name, "approved_at": s.approved_at, "reason": s.approval_reason}
            for s in rounds
        ],
        "budget_sen": sum(s.group.budget_sen for s in chosen), "totals": totals, "rows": rows,
        "pending": [
            {"reference": r.reference, "title": r.title, "neighbourhood": r.neighbourhood.name,
             "category": r.category.name, "cost_sen": r.confirmed_cost_sen}
            for r in pending
        ],
    }
