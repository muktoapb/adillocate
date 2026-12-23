import logging
import secrets

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

log = logging.getLogger("adillocate")


class AppError(Exception):
    """An expected problem with a plain message that is safe to show to the person."""

    def __init__(self, status: int, code: str, message: str, fields: dict[str, str] | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.fields = status, code, message, fields or {}


def not_found(what: str = "page") -> AppError:
    return AppError(404, "not_found", f"We could not find that {what}, or you do not have access to it.")


def conflict_changed() -> AppError:
    return AppError(
        409, "changed", "Someone else has changed this since you opened it. Load the latest version and try again."
    )


def field_error(field: str, message: str) -> AppError:
    return AppError(422, "invalid", message, {field: message})


def _body(code: str, message: str, fields: dict[str, str] | None = None) -> dict:
    return {
        "error": {
            "code": code,
            "message": message,
            "fields": fields or {},
            "reference": secrets.token_hex(4).upper(),
        }
    }


def _plain(err: dict) -> str:
    kind, ctx = err["type"], err.get("ctx", {})
    if kind in ("missing", "string_too_short"):
        least = ctx.get("min_length", 1)
        return "This is required." if least <= 1 else f"Enter at least {least} characters."
    if kind == "string_too_long":
        return f"Use {ctx['max_length']} characters or fewer."
    if kind == "greater_than_equal":
        return f"Enter {ctx['ge']} or more."
    if kind == "less_than_equal":
        return f"Enter {ctx['le']} or less."
    if kind == "greater_than":
        return f"Enter more than {ctx['gt']}."
    if kind == "value_error":
        return str(ctx.get("error", err["msg"]))
    if kind.startswith(("int", "float", "decimal")):
        return "Enter a whole number."
    return "Check this value."


def install(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def app_error(_: Request, exc: AppError):
        body = _body(exc.code, exc.message, exc.fields)
        log.info("%s %s ref=%s", exc.status, exc.code, body["error"]["reference"])
        return JSONResponse(body, exc.status)

    @app.exception_handler(RequestValidationError)
    async def invalid(_: Request, exc: RequestValidationError):
        fields = {str(e["loc"][-1]): _plain(e) for e in exc.errors()}
        return JSONResponse(_body("invalid", "Some details need fixing.", fields), 422)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException):
        message = "We could not find that." if exc.status_code == 404 else "That action is not available."
        return JSONResponse(_body("http_error", message), exc.status_code)

    @app.exception_handler(Exception)
    async def unexpected(_: Request, exc: Exception):
        body = _body("server_error", "Something went wrong on our side. Nothing was changed. Please try again.")
        log.error("Unexpected error ref=%s", body["error"]["reference"], exc_info=exc)
        return JSONResponse(body, 500)
