from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import delete, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError, conflict_changed, field_error, not_found
from app.models import (
    AllocationDecision, Attachment, Category, Clarification, Neighbourhood, Request, RequestEvent, Role, Status,
    reference_seq,
)
from app.security import CurrentUser, officer, representative, representative_or_officer
from app.services import files
from app.services.lifecycle import clear_score, label, lock, move

router = APIRouter(tags=["requests"])

MAX_COST = 10**13  # RM 100 billion, in sen
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Key = Annotated[str, StringConstraints(min_length=8, max_length=64)]


class DraftFields(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ""
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4000)] = ""
    neighbourhood_id: int | None = None
    category_id: int | None = None
    urgency: int | None = Field(None, ge=1, le=5)
    cost_sen: int | None = Field(None, ge=0, le=MAX_COST)
    people: int | None = Field(None, ge=0, le=100_000_000)


class DraftCreate(DraftFields):
    client_key: Key


class DraftUpdate(DraftFields):
    version: int


class Submit(BaseModel):
    version: int
    submit_key: Key


class StatusChange(BaseModel):
    action: Literal["start_review", "validate", "reject", "reopen", "return_to_round"]
    version: int
    reason: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    urgency: int | None = Field(None, ge=1, le=5)
    cost_sen: int | None = Field(None, ge=0, le=MAX_COST)
    people: int | None = Field(None, ge=0, le=100_000_000)
    feasibility: int | None = Field(None, ge=1, le=5)


class Question(BaseModel):
    question: Text
    version: int


class Reply(BaseModel):
    reply: Text


def summary(r: Request) -> dict:
    return {
        "id": r.id, "reference": r.reference, "title": r.title, "status": r.status, "version": r.version,
        "neighbourhood": r.neighbourhood and {"id": r.neighbourhood.id, "name": r.neighbourhood.name},
        "category": r.category and {"id": r.category.id, "name": r.category.name},
        "urgency": r.urgency if r.confirmed_urgency is None else r.confirmed_urgency,
        "cost_sen": r.cost_in_use,
        "people": r.people if r.confirmed_people is None else r.confirmed_people,
        "submitted_at": r.submitted_at, "updated_at": r.updated_at,
    }


# Notes on these events are written for the representative. Other notes stay with officers.
SHARED_NOTES = {"rejected", "clarification_requested", "clarification_answered", "approved", "deferred", "declined"}
# Scoring is internal work, so representatives see the status change but no score.
OFFICER_ONLY = {"rescored", "priority_retained", "priority_adjusted"}


def detail(db: Session, r: Request, user: CurrentUser) -> dict:
    is_officer = user.role == Role.officer
    events = db.scalars(select(RequestEvent).where(RequestEvent.request_id == r.id).order_by(RequestEvent.id)).all()
    decision = db.scalar(
        select(AllocationDecision).where(AllocationDecision.request_id == r.id)
        .order_by(AllocationDecision.id.desc()).limit(1)
    )

    def who(actor) -> str:
        return actor.name if is_officer or actor.id == user.id else "Council officer"

    data = summary(r) | {
        "description": r.description,
        "submitted": {"urgency": r.urgency, "cost_sen": r.cost_sen, "people": r.people},
        "attachments": [
            {"id": a.id, "name": a.original_name, "size": a.size, "content_type": a.content_type}
            for a in db.scalars(select(Attachment).where(Attachment.request_id == r.id).order_by(Attachment.id))
        ],
        "clarifications": [
            {"id": c.id, "question": c.question, "asked_at": c.asked_at, "reply": c.reply, "replied_at": c.replied_at}
            for c in db.scalars(select(Clarification).where(Clarification.request_id == r.id).order_by(Clarification.id))
        ],
        "events": [
            {
                "id": e.id, "event": e.event, "from_status": e.from_status, "to_status": e.to_status, "at": e.at,
                "actor": who(e.actor), "note": e.note if is_officer or e.event in SHARED_NOTES else "",
            }
            for e in events if is_officer or e.event not in OFFICER_ONLY
        ],
        "decision": decision and {
            "outcome": decision.outcome, "reason": decision.reason, "at": decision.at, "officer": who(decision.officer)
        },
    }
    if is_officer:
        data |= {
            "submitter": r.submitter.name,
            "confirmed": {
                "urgency": r.confirmed_urgency, "cost_sen": r.confirmed_cost_sen, "people": r.confirmed_people,
                "feasibility": r.feasibility,
            },
            "need_index": r.neighbourhood.need_index if r.neighbourhood else None,
            "priority": r.priority,
        }
    return data


def visible(db: Session, request_id: int, user: CurrentUser) -> Request:
    r = db.get(Request, request_id)
    if r is None or (r.submitter_id != user.id if user.role == Role.representative else r.status == Status.draft):
        raise not_found("request")
    return r


def own_draft(db: Session, request_id: int, user: CurrentUser, version: int | None = None) -> Request:
    r = lock(db, request_id)
    if r.submitter_id != user.id:
        raise not_found("request")
    if r.status != Status.draft:
        raise AppError(409, "not_allowed_now", "This request has already been sent, so it can no longer be edited.")
    if version is not None and r.version != version:
        raise conflict_changed()
    return r


def check_places(db: Session, body: DraftFields) -> None:
    if body.neighbourhood_id is not None:
        area = db.get(Neighbourhood, body.neighbourhood_id)
        if not (area and area.active):
            raise field_error("neighbourhood_id", "Choose a neighbourhood from the list.")
    if body.category_id is not None:
        category = db.get(Category, body.category_id)
        if not (category and category.active):
            raise field_error("category_id", "Choose a category from the list.")


AREA_NAME = select(Neighbourhood.name).where(Neighbourhood.id == Request.neighbourhood_id).scalar_subquery()
COST = func.coalesce(Request.confirmed_cost_sen, Request.cost_sen)
URGENCY = func.coalesce(Request.confirmed_urgency, Request.urgency)
PEOPLE = func.coalesce(Request.confirmed_people, Request.people)
# Drafts can have empty values, which always come last.
COMMON_SORTS = {
    "cost": (COST.desc().nulls_last(), Request.id),
    "cost_low": (COST.asc().nulls_last(), Request.id),
    "urgency": (URGENCY.desc().nulls_last(), Request.id),
    "urgency_low": (URGENCY.asc().nulls_last(), Request.id),
    "people": (PEOPLE.desc().nulls_last(), Request.id),
    "title": (func.lower(Request.title), Request.id),
    "title_z": (func.lower(Request.title).desc(), Request.id),
    "area": (AREA_NAME.asc().nulls_last(), Request.id),
    "area_z": (AREA_NAME.desc().nulls_last(), Request.id),
    "oldest": (Request.submitted_at.asc().nulls_last(), Request.id),
    "sent": (Request.submitted_at.desc().nulls_last(), Request.id.desc()),
}
CommonSort = Literal["cost", "cost_low", "urgency", "urgency_low", "people", "title", "title_z", "area", "area_z",
                     "oldest", "sent"]
SORTS = COMMON_SORTS | {"newest": (Request.updated_at.desc(), Request.id.desc())}


def matches(q: str):
    """Requests whose title contains the text or whose reference starts with it."""
    term = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return or_(Request.title.ilike(f"%{term}%"), Request.reference.ilike(f"{term}%"))


@router.get("/requests")
def list_requests(
    q: Annotated[str, Query(max_length=100)] = "",
    status: Annotated[list[Status] | None, Query()] = None,
    neighbourhood_id: int | None = None,
    category_id: int | None = None,
    sort: CommonSort | Literal["newest"] = "newest",
    page: Annotated[int, Query(ge=1, le=100_000)] = 1,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
    user: CurrentUser = Depends(representative_or_officer),
    db: Session = Depends(get_db),
):
    where = [Request.submitter_id == user.id if user.role == Role.representative else Request.status != Status.draft]
    if q.strip():
        where.append(matches(q))
    if neighbourhood_id is not None:
        where.append(Request.neighbourhood_id == neighbourhood_id)
    if category_id is not None:
        where.append(Request.category_id == category_id)
    counts = dict(db.execute(select(Request.status, func.count()).where(*where).group_by(Request.status)).all())
    if status:
        where.append(Request.status.in_(status))
    rows = db.scalars(select(Request).where(*where).order_by(*SORTS[sort]).limit(size).offset((page - 1) * size))
    total = sum(n for s, n in counts.items() if not status or s in status)
    return {"items": [summary(r) for r in rows], "total": total, "page": page, "size": size, "status_counts": counts}


@router.post("/requests", status_code=201)
def create_draft(body: DraftCreate, user: CurrentUser = Depends(representative), db: Session = Depends(get_db)):
    check_places(db, body)
    # The key makes a repeated call return the draft that already exists.
    db.execute(
        insert(Request).values(submitter_id=user.id, status=Status.draft, **body.model_dump())
        .on_conflict_do_nothing(index_elements=["submitter_id", "client_key"])
    )
    db.commit()
    r = db.scalar(select(Request).where(Request.submitter_id == user.id, Request.client_key == body.client_key))
    return detail(db, r, user)


@router.get("/requests/{request_id}")
def get_request(
    request_id: int, user: CurrentUser = Depends(representative_or_officer), db: Session = Depends(get_db)
):
    return detail(db, visible(db, request_id, user), user)


@router.patch("/requests/{request_id}")
def save_draft(
    request_id: int, body: DraftUpdate, user: CurrentUser = Depends(representative), db: Session = Depends(get_db)
):
    r = own_draft(db, request_id, user, body.version)
    check_places(db, body)
    for name, value in body.model_dump(exclude={"version"}).items():
        setattr(r, name, value)
    r.version += 1
    db.commit()
    db.refresh(r)
    return detail(db, r, user)


@router.delete("/requests/{request_id}", status_code=204)
def delete_draft(request_id: int, user: CurrentUser = Depends(representative), db: Session = Depends(get_db)):
    r = own_draft(db, request_id, user)
    stored = db.scalars(select(Attachment.stored_name).where(Attachment.request_id == r.id)).all()
    db.execute(delete(Request).where(Request.id == r.id))
    db.commit()
    for name in stored:
        files.remove(name)


@router.post("/requests/{request_id}/submit")
def submit(request_id: int, body: Submit, user: CurrentUser = Depends(representative), db: Session = Depends(get_db)):
    r = lock(db, request_id)
    if r.submitter_id != user.id:
        raise not_found("request")
    if r.submit_key == body.submit_key:
        return detail(db, r, user)  # The same submission arriving twice.
    r = own_draft(db, request_id, user, body.version)
    missing = {
        name: message
        for name, message in {
            "title": "Enter a title.", "description": "Describe the problem.",
            "neighbourhood_id": "Choose a neighbourhood.", "category_id": "Choose a category.",
            "urgency": "Choose how urgent this is.", "cost_sen": "Enter an estimated cost of RM 0 or more.",
            "people": "Enter the number of people affected.",
        }.items()
        if getattr(r, name) in (None, "")
    }
    if missing:
        raise AppError(422, "invalid", "Some details are missing.", missing)
    check_places(db, DraftFields(neighbourhood_id=r.neighbourhood_id, category_id=r.category_id))
    r.reference = f"R-{db.scalar(select(reference_seq.next_value()))}"
    r.submitted_at = datetime.now(UTC)
    r.submit_key = body.submit_key
    move(db, r, Status.submitted, user.id, "submitted")
    db.commit()
    db.refresh(r)
    return detail(db, r, user)


@router.post("/requests/{request_id}/attachments", status_code=201)
def add_attachment(
    request_id: int, file: UploadFile = File(), user: CurrentUser = Depends(representative),
    db: Session = Depends(get_db),
):
    r = own_draft(db, request_id, user)
    if db.scalar(select(func.count()).where(Attachment.request_id == r.id)) >= files.MAX_FILES:
        raise field_error("file", "You can add up to 3 files. Remove one first.")
    data = file.file.read(files.MAX_BYTES + 1)
    stored, kind = files.store(data)
    try:
        name = (file.filename or "file").replace("\\", "/").split("/")[-1][-200:]
        a = Attachment(request_id=r.id, original_name=name, stored_name=stored, content_type=kind, size=len(data))
        db.add(a)
        db.commit()
    except Exception:
        files.remove(stored)
        raise
    return {"id": a.id, "name": a.original_name, "size": a.size, "content_type": a.content_type}


@router.get("/attachments/{attachment_id}")
def download(
    attachment_id: int, user: CurrentUser = Depends(representative_or_officer), db: Session = Depends(get_db)
):
    a = db.get(Attachment, attachment_id)
    if a is None:
        raise not_found("file")
    visible(db, a.request_id, user)
    path = files.path(a.stored_name)
    if not path.exists():
        raise not_found("file")
    return FileResponse(path, media_type=a.content_type, filename=a.original_name)


@router.delete("/attachments/{attachment_id}", status_code=204)
def remove_attachment(attachment_id: int, user: CurrentUser = Depends(representative), db: Session = Depends(get_db)):
    a = db.get(Attachment, attachment_id)
    if a is None:
        raise not_found("file")
    own_draft(db, a.request_id, user)
    db.delete(a)
    db.commit()
    files.remove(a.stored_name)


# Two actions can lead to the same status, so each action also names the one status it starts from.
STARTS_FROM = {
    "start_review": Status.submitted, "validate": Status.in_review, "reject": Status.in_review,
    "reopen": Status.decision_pending, "return_to_round": Status.deferred,
}


@router.patch("/requests/{request_id}/status")
def change_status(
    request_id: int, body: StatusChange, user: CurrentUser = Depends(officer), db: Session = Depends(get_db)
):
    visible(db, request_id, user)
    r = lock(db, request_id, body.version)
    if r.status != STARTS_FROM[body.action]:
        raise AppError(
            409, "not_allowed_now",
            f"This request is {label(r.status).lower()}, so that action is not available. Load the latest version.",
        )
    if body.action in ("reject", "reopen") and not body.reason:
        raise field_error("reason", "Enter a reason.")
    if body.action == "start_review":
        move(db, r, Status.in_review, user.id, "review_started")
    elif body.action == "validate":
        missing = {
            name: message
            for name, message in {
                "urgency": "Confirm the urgency.", "cost_sen": "Confirm the cost.",
                "people": "Confirm the people affected.", "feasibility": "Rate the feasibility.",
            }.items()
            if getattr(body, name) is None
        }
        if missing:
            raise AppError(422, "invalid", "Confirm every value before you validate.", missing)
        r.confirmed_urgency, r.confirmed_cost_sen = body.urgency, body.cost_sen
        r.confirmed_people, r.feasibility = body.people, body.feasibility
        move(db, r, Status.validated, user.id, "validated", body.reason)
    elif body.action == "reject":
        move(db, r, Status.rejected, user.id, "rejected", body.reason)
    elif body.action == "reopen":
        move(db, r, Status.in_review, user.id, "reopened", body.reason)
        clear_score(r)
    else:
        move(db, r, Status.decision_pending, user.id, "returned_to_round", body.reason)
    db.commit()
    db.refresh(r)
    return detail(db, r, user)


@router.post("/requests/{request_id}/clarifications", status_code=201)
def ask(request_id: int, body: Question, user: CurrentUser = Depends(officer), db: Session = Depends(get_db)):
    visible(db, request_id, user)
    r = lock(db, request_id, body.version)
    move(db, r, Status.clarification, user.id, "clarification_requested", body.question)
    db.add(Clarification(request_id=r.id, officer_id=user.id, question=body.question))
    db.commit()
    db.refresh(r)
    return detail(db, r, user)


@router.post("/clarifications/{clarification_id}/reply")
def answer(
    clarification_id: int, body: Reply, user: CurrentUser = Depends(representative), db: Session = Depends(get_db)
):
    c = db.get(Clarification, clarification_id)
    if c is None:
        raise not_found("question")
    r = lock(db, c.request_id)
    if r.submitter_id != user.id:
        raise not_found("question")
    db.refresh(c)
    if c.reply is not None:
        raise AppError(409, "already_answered", "This question already has a reply.")
    c.reply, c.replied_at = body.reply, datetime.now(UTC)
    move(db, r, Status.submitted, user.id, "clarification_answered", body.reply)
    db.commit()
    db.refresh(r)
    return detail(db, r, user)
