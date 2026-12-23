"""Sign-in, sessions and permissions."""

import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, Request
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import SessionLocal
from app.errors import AppError
from app.models import LoginFailure, Role, User, UserSession

COOKIE = "adillocate_session"
hasher = PasswordHasher(time_cost=2, memory_cost=19_456, parallelism=1)
# Checked when the email is unknown, so timing does not reveal which emails exist.
_DUMMY = hasher.hash(secrets.token_hex(16))

WINDOW = timedelta(minutes=15)
MAX_PER_ACCOUNT_AND_IP = 5
MAX_PER_IP = 50
MAX_PER_ACCOUNT = 30


@dataclass(frozen=True)
class CurrentUser:
    id: int
    name: str
    email: str
    role: str
    must_change_password: bool


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def password_ok(stored: str, given: str) -> bool:
    try:
        return hasher.verify(stored, given)
    except (VerifyMismatchError, InvalidHashError):
        return False


def client_ip(request: Request) -> str:
    # Caddy sets this header itself and overwrites anything the browser sent.
    return (request.headers.get("x-real-ip") or (request.client.host if request.client else ""))[:64]


def sign_in(db: Session, email: str, password: str, ip: str) -> tuple[User, str]:
    email = email.strip().lower()
    now = datetime.now(UTC)
    since = now - WINDOW
    pair, by_ip, by_account = db.execute(
        select(
            func.count().filter(LoginFailure.email == email, LoginFailure.ip == ip),
            func.count().filter(LoginFailure.ip == ip),
            func.count().filter(LoginFailure.email == email),
        ).where(LoginFailure.at > since, or_(LoginFailure.email == email, LoginFailure.ip == ip))
    ).one()
    if pair >= MAX_PER_ACCOUNT_AND_IP or by_ip >= MAX_PER_IP or by_account >= MAX_PER_ACCOUNT:
        raise AppError(429, "too_many_attempts", "Too many failed sign-ins. Wait 15 minutes, then try again.")

    user = db.scalar(select(User).where(User.email == email))
    valid = password_ok(user.password_hash if user else _DUMMY, password)
    if not (user and valid and user.active):
        db.add(LoginFailure(email=email, ip=ip))
        db.commit()
        raise AppError(401, "bad_credentials", "The email or password is not correct.")

    db.execute(delete(LoginFailure).where(or_(LoginFailure.email == email, LoginFailure.at < since)))
    db.execute(delete(UserSession).where(UserSession.expires_at < now))
    token = secrets.token_urlsafe(32)
    db.add(
        UserSession(
            token_hash=hash_token(token), user_id=user.id, expires_at=now + timedelta(hours=settings.session_hours)
        )
    )
    db.commit()
    return user, token


def signed_in_any(request: Request) -> CurrentUser:
    """Who is signed in, including people who still have to change a temporary password."""
    token = request.cookies.get(COOKIE)
    if token:
        with SessionLocal() as db:
            user = db.scalar(
                select(User)
                .join(UserSession, UserSession.user_id == User.id)
                .where(
                    UserSession.token_hash == hash_token(token),
                    UserSession.expires_at > func.now(),
                    User.active,
                )
            )
            if user:
                return CurrentUser(user.id, user.name, user.email, user.role, user.must_change_password)
    raise AppError(401, "signed_out", "Your session has ended. Sign in again to continue.")


def signed_in(user: CurrentUser = Depends(signed_in_any)) -> CurrentUser:
    if user.must_change_password:
        raise AppError(403, "password_change_required", "Choose a new password before you continue.")
    return user


def _require(*roles: Role):
    def check(user: CurrentUser = Depends(signed_in)) -> CurrentUser:
        if user.role not in roles:
            raise AppError(403, "no_permission", "Your account does not have access to this.")
        return user

    return check


representative = _require(Role.representative)
officer = _require(Role.officer)
administrator = _require(Role.administrator)
representative_or_officer = _require(Role.representative, Role.officer)
