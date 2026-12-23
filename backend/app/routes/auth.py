from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.errors import field_error
from app.models import Category, Neighbourhood, User, UserSession
from app.security import (
    COOKIE, CurrentUser, client_ip, hash_token, hasher, password_ok, sign_in, signed_in, signed_in_any,
)

router = APIRouter(tags=["auth"])


class Login(BaseModel):
    email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=200)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=200)
    new_password: str = Field(min_length=12, max_length=200)


def me_json(user) -> dict:
    return {
        "id": user.id, "name": user.name, "email": user.email, "role": user.role,
        "must_change_password": user.must_change_password,
    }


@router.post("/auth/login")
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    user, token = sign_in(db, body.email, body.password, client_ip(request))
    response.set_cookie(
        COOKIE, token, max_age=settings.session_hours * 3600, httponly=True, secure=settings.cookie_secure,
        samesite="lax", path="/api",
    )
    return me_json(user)


@router.post("/auth/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    if token := request.cookies.get(COOKIE):
        db.execute(delete(UserSession).where(UserSession.token_hash == hash_token(token)))
        db.commit()
    response.delete_cookie(COOKIE, path="/api")


@router.get("/auth/me")
def me(user: CurrentUser = Depends(signed_in_any)):
    return me_json(user)


@router.post("/auth/password")
def change_password(
    body: PasswordChange, request: Request, user: CurrentUser = Depends(signed_in_any), db: Session = Depends(get_db)
):
    row = db.get_one(User, user.id)
    if not password_ok(row.password_hash, body.current_password):
        raise field_error("current_password", "This is not your current password.")
    if body.new_password == body.current_password:
        raise field_error("new_password", "Choose a password you have not just used.")
    row.password_hash = hasher.hash(body.new_password)
    row.must_change_password = False
    # Sign out everywhere else.
    db.execute(
        delete(UserSession).where(
            UserSession.user_id == user.id, UserSession.token_hash != hash_token(request.cookies[COOKIE])
        )
    )
    db.commit()
    return me_json(row)


@router.get("/reference-data")
def reference_data(_: CurrentUser = Depends(signed_in), db: Session = Depends(get_db)):
    return {
        "neighbourhoods": [
            {"id": n.id, "name": n.name}
            for n in db.scalars(select(Neighbourhood).where(Neighbourhood.active).order_by(Neighbourhood.name))
        ],
        "categories": [
            {"id": c.id, "name": c.name}
            for c in db.scalars(select(Category).where(Category.active).order_by(Category.name))
        ],
    }
