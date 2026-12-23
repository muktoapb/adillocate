import logging

from fastapi import FastAPI, Request
from sqlalchemy import text

from app import errors
from app.db import SessionLocal
from app.errors import _body
from app.routes import admin, auth, priorities, reports, requests, scenarios
from fastapi.responses import JSONResponse

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

app = FastAPI(title="Adillocate API", docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
errors.install(app)


@app.middleware("http")
async def protect(request: Request, call_next):
    # A page on another site cannot add this header without a permission this API never gives.
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("x-requested-with") != "adillocate":
        return JSONResponse(_body("blocked", "This action must be started from Adillocate."), 403)
    response = await call_next(request)
    response.headers.setdefault("Cache-Control", "no-store")
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


for module in (auth, requests, priorities, scenarios, reports, admin):
    app.include_router(module.router, prefix="/api")


@app.get("/api/health", tags=["health"])
def health():
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse({"status": "unavailable"}, 503)
    return {"status": "ok"}
