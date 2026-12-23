"""The request lifecycle. Every status change in the app goes through `move`."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import AppError, conflict_changed, not_found
from app.models import Request, RequestEvent, Status as S

ALLOWED: set[tuple[str, str]] = {
    (S.draft, S.submitted),
    (S.submitted, S.in_review),
    (S.in_review, S.clarification),
    (S.clarification, S.submitted),
    (S.in_review, S.validated),
    (S.in_review, S.rejected),
    (S.validated, S.decision_pending),
    (S.decision_pending, S.validated),
    (S.decision_pending, S.in_review),
    (S.decision_pending, S.approved),
    (S.decision_pending, S.deferred),
    (S.decision_pending, S.rejected),
    (S.deferred, S.decision_pending),
}


def label(status: str) -> str:
    return "Clarification requested" if status == S.clarification else status.replace("_", " ").capitalize()


def lock(db: Session, request_id: int, version: int | None = None) -> Request:
    """Load a request and hold it until the transaction ends. A stale version is refused."""
    req = db.scalar(select(Request).where(Request.id == request_id).with_for_update(of=Request))
    if req is None:
        raise not_found("request")
    if version is not None and req.version != version:
        raise conflict_changed()
    return req


def record(db: Session, req: Request, actor_id: int, event: str, note: str = "", before: str | None = None) -> None:
    db.add(
        RequestEvent(
            request_id=req.id, actor_id=actor_id, event=event, from_status=before, to_status=req.status, note=note
        )
    )


def move(db: Session, req: Request, to: str, actor_id: int, event: str, note: str = "") -> None:
    before = req.status
    if (before, to) not in ALLOWED:
        raise AppError(
            409,
            "not_allowed_now",
            f"This request is {label(before).lower()}, so it cannot become {label(to).lower()}.",
        )
    req.status = to
    req.version += 1
    record(db, req, actor_id, event, note, before)


def clear_score(req: Request) -> None:
    req.current_assessment_id = None
    req.priority = None
