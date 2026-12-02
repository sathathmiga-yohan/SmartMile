import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException

from .admin_api import admin_api
from .auth_api import auth, users
from .booking_api import admin_bookings, admin_date_changes, bookings
from .contact_api import contact
from .config import UPLOADS, settings
from .security import DB
from .vehicle_api import admin_fleet, vehicles


logger = logging.getLogger("velora")
app = FastAPI(title=settings.app_name, version="1.0.0", debug=False)


def error(status, message, headers=None, fields=None):
    return JSONResponse(status_code=status, content={"detail": message, "fields": fields or []}, headers=headers)


@app.exception_handler(HTTPException)
async def http_error(request, exc):
    return error(exc.status_code, exc.detail, exc.headers)


@app.exception_handler(RequestValidationError)
async def invalid_request(request, exc):
    return error(422, "Check the highlighted fields", fields=[
        {"field": ".".join(str(item) for item in issue["loc"]), "message": issue["msg"]}
        for issue in exc.errors()
    ])


@app.exception_handler(SQLAlchemyError)
async def database_error(request, exc):
    logger.error("Database operation failed on %s (%s)", request.method, type(exc).__name__)
    return error(500, "Unable to complete the operation")


class RequestLimits:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        async def secure_send(event):
            if event["type"] == "http.response.start":
                event["headers"].extend([
                    (b"x-content-type-options", b"nosniff"), (b"x-frame-options", b"DENY"),
                    (b"referrer-policy", b"strict-origin-when-cross-origin"),
                    (b"permissions-policy", b"camera=(), microphone=(), geolocation=()"),
                ])
                headers = dict(scope["headers"])
                if b"authorization" in headers or scope["path"].startswith("/api/v1/auth/"):
                    if not any(key == b"cache-control" for key, _ in event["headers"]):
                        event["headers"].append((b"cache-control", b"no-store"))
                if settings.cookie_secure:
                    event["headers"].append((b"strict-transport-security", b"max-age=31536000"))
            await send(event)

        if scope["method"] not in {"POST", "PUT", "PATCH", "DELETE"}:
            await self.app(scope, receive, secure_send)
            return
        limit = 6 * 1024 * 1024 if scope["path"].endswith("/images") else 64 * 1024
        body = bytearray()
        while True:
            event = await receive()
            if event["type"] == "http.disconnect":
                return
            body.extend(event.get("body", b""))
            if len(body) > limit:
                await error(413, "Request exceeds size limit")(scope, receive, secure_send)
                return
            if not event.get("more_body"):
                break

        async def replay():
            nonlocal body
            if body is None:
                return await receive()
            result = {"type": "http.request", "body": bytes(body), "more_body": False}
            body = None
            return result

        await self.app(scope, replay, secure_send)


app.add_middleware(RequestLimits)
app.add_middleware(CORSMiddleware, allow_origins=[settings.frontend_url], allow_credentials=True,
                   allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
                   allow_headers=["Authorization", "Content-Type", "X-Velora-CSRF"])
for router in [auth, users, vehicles, bookings, admin_fleet, admin_bookings, admin_date_changes, admin_api, contact]:
    app.include_router(router, prefix="/api/v1")

UPLOADS.mkdir(exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS), name="uploads")


@app.get("/api/v1/health", tags=["health"])
def health(db: DB):
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(503, "Database unavailable") from None
    return {"status": "ok", **({"test_database": True} if settings.app_env == "test" else {})}



