import re
import secrets
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import AfterValidator, BaseModel, Field, StringConstraints
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError, field_error, not_found
from app.models import AdminEvent, AiSettings, Category, Neighbourhood, Role, ScoringVersion, User, UserSession
from app.security import CurrentUser, administrator, hasher
from app.services import ai

router = APIRouter(prefix="/admin", tags=["administration"])


def _email(value: str) -> str:
    value = value.strip().lower()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
        raise ValueError("Enter an email address such as name@example.com.")
    return value


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Email = Annotated[str, StringConstraints(max_length=254), AfterValidator(_email)]
Admin = Annotated[CurrentUser, Depends(administrator)]
Db = Annotated[Session, Depends(get_db)]


class UserCreate(BaseModel):
    name: Name
    email: Email
    role: Role


class UserUpdate(BaseModel):
    name: Name | None = None
    role: Role | None = None
    active: bool | None = None
    reset_password: bool = False


class AreaCreate(BaseModel):
    name: Name
    need_index: int = Field(ge=0, le=100)
    data_source: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""


class AreaUpdate(BaseModel):
    name: Name | None = None
    need_index: int | None = Field(None, ge=0, le=100)
    data_source: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    active: bool | None = None


class CategoryCreate(BaseModel):
    name: Name


class CategoryUpdate(BaseModel):
    name: Name | None = None
    active: bool | None = None


class VersionCreate(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
    urgency_weight: int = Field(ge=0, le=100)
    impact_weight: int = Field(ge=0, le=100)
    need_weight: int = Field(ge=0, le=100)
    feasibility_weight: int = Field(ge=0, le=100)


class AiUpdate(BaseModel):
    model: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
    send_text: bool
    score_with: Literal["ai", "formula"] = "ai"
    # Left out: the saved key stays.
    api_key: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = None
    remove_key: bool = False


def user_json(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "role": u.role, "active": u.active,
            "must_change_password": u.must_change_password}


def area_json(n: Neighbourhood) -> dict:
    return {"id": n.id, "name": n.name, "need_index": n.need_index, "data_source": n.data_source, "active": n.active}


def category_json(c: Category) -> dict:
    return {"id": c.id, "name": c.name, "active": c.active}


def version_json(v: ScoringVersion) -> dict:
    return {"id": v.id, "name": v.name, "method": v.method, "urgency_weight": v.urgency_weight,
            "impact_weight": v.impact_weight, "need_weight": v.need_weight,
            "feasibility_weight": v.feasibility_weight, "active": v.active, "created_at": v.created_at}


def log(db: Session, admin: CurrentUser, action: str, subject: str, old: dict | None, new: dict | None) -> None:
    db.add(AdminEvent(administrator_id=admin.id, action=action, subject=subject, old_value=old, new_value=new))


def save(db: Session, field: str, message: str) -> None:
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise field_error(field, message) from None


def edit(db: Session, admin: CurrentUser, row, body: BaseModel, kind: str, taken: str) -> None:
    changes = {k: v for k, v in body.model_dump(exclude_none=True, mode="json").items() if getattr(row, k) != v}
    if not changes:
        return
    old = {k: getattr(row, k) for k in changes}
    subject = row.name
    for k, v in changes.items():
        setattr(row, k, v)
    save(db, "name", taken)
    log(db, admin, f"{kind}_changed", subject, old, changes)


@router.get("/users")
def users(_: Admin, db: Db):
    return [user_json(u) for u in db.scalars(select(User).order_by(User.name))]


@router.post("/users", status_code=201)
def create_user(body: UserCreate, admin: Admin, db: Db):
    temporary = secrets.token_urlsafe(12)
    u = User(name=body.name, email=body.email, role=body.role, password_hash=hasher.hash(temporary))
    db.add(u)
    save(db, "email", "Another account already uses this email.")
    log(db, admin, "user_created", u.name, None, {"role": u.role})
    db.commit()
    # Shown once. Only its hash is stored.
    return user_json(u) | {"temporary_password": temporary}


@router.patch("/users/{user_id}")
def update_user(user_id: int, body: UserUpdate, admin: Admin, db: Db):
    u = db.get(User, user_id, with_for_update=True)
    if u is None:
        raise not_found("user")
    if u.id == admin.id and (body.active is False or body.role not in (None, Role.administrator)):
        raise AppError(409, "own_account", "You cannot deactivate your own account or change its role.")
    old = {"name": u.name, "role": u.role, "active": u.active}
    changes = {k: v for k, v in body.model_dump(exclude_none=True, mode="json", exclude={"reset_password"}).items()
               if old[k] != v}
    for k, v in changes.items():
        setattr(u, k, v)
    if changes:
        log(db, admin, "user_changed", old["name"], {k: old[k] for k in changes}, changes)
    result = {}
    if body.reset_password:
        temporary = secrets.token_urlsafe(12)
        u.password_hash, u.must_change_password = hasher.hash(temporary), True
        log(db, admin, "password_reset", u.name, None, None)
        result = {"temporary_password": temporary}
    if body.reset_password or "role" in changes or changes.get("active") is False:
        db.execute(delete(UserSession).where(UserSession.user_id == u.id))
    db.commit()
    return user_json(u) | result


@router.get("/neighbourhoods")
def areas(_: Admin, db: Db):
    return [area_json(n) for n in db.scalars(select(Neighbourhood).order_by(Neighbourhood.name))]


@router.post("/neighbourhoods", status_code=201)
def create_area(body: AreaCreate, admin: Admin, db: Db):
    n = Neighbourhood(**body.model_dump())
    db.add(n)
    save(db, "name", "A neighbourhood with this name already exists.")
    log(db, admin, "neighbourhood_created", n.name, None, body.model_dump())
    db.commit()
    return area_json(n)


@router.patch("/neighbourhoods/{area_id}")
def update_area(area_id: int, body: AreaUpdate, admin: Admin, db: Db):
    n = db.get(Neighbourhood, area_id, with_for_update=True)
    if n is None:
        raise not_found("neighbourhood")
    edit(db, admin, n, body, "neighbourhood", "A neighbourhood with this name already exists.")
    db.commit()
    return area_json(n)


@router.get("/categories")
def categories(_: Admin, db: Db):
    return [category_json(c) for c in db.scalars(select(Category).order_by(Category.name))]


@router.post("/categories", status_code=201)
def create_category(body: CategoryCreate, admin: Admin, db: Db):
    c = Category(name=body.name)
    db.add(c)
    save(db, "name", "A category with this name already exists.")
    log(db, admin, "category_created", c.name, None, body.model_dump())
    db.commit()
    return category_json(c)


@router.patch("/categories/{category_id}")
def update_category(category_id: int, body: CategoryUpdate, admin: Admin, db: Db):
    c = db.get(Category, category_id, with_for_update=True)
    if c is None:
        raise not_found("category")
    edit(db, admin, c, body, "category", "A category with this name already exists.")
    db.commit()
    return category_json(c)


@router.get("/scoring-versions")
def versions(_: Admin, db: Db):
    return [version_json(v) for v in db.scalars(select(ScoringVersion).order_by(ScoringVersion.id.desc()))]


@router.post("/scoring-versions", status_code=201)
def create_version(body: VersionCreate, admin: Admin, db: Db):
    total = body.urgency_weight + body.impact_weight + body.need_weight + body.feasibility_weight
    if total != 100:
        raise field_error("weights", f"The weights add up to {total}%. They must total 100%.")
    v = ScoringVersion(**body.model_dump(), created_by=admin.id)
    db.add(v)
    save(db, "name", "A version with this name already exists.")
    log(db, admin, "scoring_version_created", v.name, None, body.model_dump())
    db.commit()
    return version_json(v)


@router.post("/scoring-versions/{version_id}/activate")
def activate(version_id: int, admin: Admin, db: Db):
    rows = db.scalars(select(ScoringVersion).order_by(ScoringVersion.id).with_for_update()).all()
    v = next((x for x in rows if x.id == version_id), None)
    if v is None:
        raise not_found("scoring version")
    if not v.active:
        old = next((x.name for x in rows if x.active), None)
        db.execute(update(ScoringVersion).where(ScoringVersion.active).values(active=False))
        v.active = True
        log(db, admin, "scoring_version_activated", v.name, {"active": old}, {"active": v.name})
        db.commit()
    return version_json(v)


def ai_json(row: AiSettings | None) -> dict:
    key = ai.saved_key(row)
    return {
        "has_key": key is not None, "key_end": key and key[-4:],
        # The key is saved, but the database password it was encrypted with has changed.
        "key_unreadable": bool(row and row.api_key and key is None),
        "model": row.model if row else ai.DEFAULT_MODEL, "send_text": row.send_text if row else True,
        "score_with": row.score_with if row else "ai",
        "suggested": ai.SUGGESTED,
    }


@router.get("/ai-settings")
def ai_settings(_: Admin, db: Db):
    return ai_json(db.get(AiSettings, 1))


@router.put("/ai-settings")
def save_ai_settings(body: AiUpdate, admin: Admin, db: Db):
    if not ai.MODEL_NAME.fullmatch(body.model):
        raise field_error("model", f"Enter the name as OpenRouter shows it, such as {ai.DEFAULT_MODEL}.")
    if body.api_key and not ai.KEY.fullmatch(body.api_key):
        raise field_error("api_key", "This does not look like an OpenRouter key. Copy the whole key and paste it again.")
    row = db.get(AiSettings, 1, with_for_update=True)
    old = {"model": row.model, "send_text": row.send_text, "score_with": row.score_with} if row else {}
    if row is None:
        row = AiSettings(id=1)
        db.add(row)
    new = {"model": body.model, "send_text": body.send_text, "score_with": body.score_with}
    row.model, row.send_text, row.score_with = body.model, body.send_text, body.score_with
    changes = {k: v for k, v in new.items() if old.get(k) != v}
    # The history says that the key changed, never what it is.
    if body.remove_key:
        if row.api_key:
            changes["api_key"] = "removed"
        row.api_key = None
    elif body.api_key:
        row.api_key, changes["api_key"] = ai.encrypt(body.api_key), "replaced" if row.api_key else "added"
    if changes:
        log(db, admin, "ai_settings_changed", "AI model", {k: old[k] for k in changes if k in old} or None, changes)
    db.commit()
    return ai_json(row)


@router.get("/ai-settings/models")
def ai_models(_: Admin):
    return ai.list_models()


@router.post("/ai-settings/test")
def test_ai(_: Admin, db: Db):
    """Ask about an invented case, so nothing from a real request is sent."""
    connection = ai.connect(db)
    db.close()  # Give the database connection back while waiting for the model.
    answer = ai.ask(connection, ai.EXAMPLE)
    return {"model": connection.model, "score": answer.score, "reason": answer.reason}


@router.get("/events")
def events(
    _: Admin, db: Db, page: Annotated[int, Query(ge=1, le=100_000)] = 1,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
):
    rows = db.scalars(select(AdminEvent).order_by(AdminEvent.id.desc()).limit(size).offset((page - 1) * size))
    return {
        "total": db.scalar(select(func.count()).select_from(AdminEvent)), "page": page, "size": size,
        "items": [{"id": e.id, "action": e.action, "subject": e.subject, "old": e.old_value, "new": e.new_value,
                   "administrator": e.administrator.name, "at": e.at} for e in rows],
    }
