from collections import defaultdict, deque
from datetime import timedelta
import hashlib
import hmac
import secrets
from threading import Lock
from time import monotonic
from typing import Annotated
from uuid import uuid4

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import db_session, settings, utcnow
from .models import RefreshSession, Role, User


DB = Annotated[Session, Depends(db_session)]
hasher = PasswordHasher()
dummy_password = hasher.hash(secrets.token_urlsafe(32))
scheme = HTTPBearer(auto_error=False)
COOKIE = "velora_refresh"
COOKIE_PATH = "/api/v1/auth"
attempts = defaultdict(deque)
rate_lock = Lock()
last_cleanup = 0.0


def rate_limit(request: Request):
    global last_cleanup
    client = request.client.host if request.client else "unknown"
    path = request.url.path
    session_operation = path.endswith(("/refresh", "/logout"))
    if session_operation and COOKIE not in request.cookies:
        return
    limit = 60 if session_operation else 12
    key = (client, path)
    now = monotonic()
    with rate_lock:
        if now - last_cleanup >= 60:
            for expired in [key for key, history in attempts.items() if history[-1] <= now - 60]:
                del attempts[expired]
            last_cleanup = now
        if len(attempts) >= 10000 and key not in attempts:
            raise HTTPException(429, "Too many authentication requests")
        history = attempts[key]
        while history and history[0] <= now - 60:
            history.popleft()
        if len(history) >= limit:
            raise HTTPException(429, "Too many authentication requests", headers={"Retry-After": "60"})
        history.append(now)


def cookie_csrf(request: Request):
    if request.headers.get("origin") != settings.frontend_url or request.headers.get("x-velora-csrf") != "1":
        raise HTTPException(403, "Request origin could not be verified")


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def verify_password(value, stored):
    try:
        return hasher.verify(stored or dummy_password, value)
    except VerifyMismatchError:
        return False


def issue(db, user, response):
    now = utcnow()
    secret = secrets.token_urlsafe(48)
    session = RefreshSession(id=str(uuid4()), user_id=user.id, token_hash=digest(secret),
                             expires_at=now + timedelta(days=settings.jwt_refresh_token_expire_days))
    db.add(session)
    db.commit()
    token = jwt.encode({"sub": str(user.id), "sid": session.id, "iss": settings.jwt_issuer,
                        "aud": settings.jwt_audience, "iat": now,
                        "exp": now + timedelta(minutes=settings.jwt_access_token_expire_minutes)},
                       settings.jwt_secret_key, algorithm="HS256")
    response.set_cookie(COOKIE, f"{session.id}.{secret}", httponly=True, secure=settings.cookie_secure,
                        samesite="lax", path=COOKIE_PATH, max_age=settings.jwt_refresh_token_expire_days * 86400)
    response.headers["Cache-Control"] = "no-store"
    return {"access_token": token, "user": user}


def cookie_session(request, db):
    value = request.cookies.get(COOKIE, "")
    identifier, separator, secret = value.partition(".")
    if not separator or len(identifier) != 36 or len(secret) != 64:
        return None, None
    candidate = db.get(RefreshSession, identifier)
    if not candidate or not hmac.compare_digest(candidate.token_hash, digest(secret)):
        return None, None
    user = db.scalar(select(User).where(User.id == candidate.user_id).with_for_update())
    session = db.scalar(select(RefreshSession).where(RefreshSession.id == identifier)
                        .with_for_update().execution_options(populate_existing=True))
    return user, session


def unauthorized():
    return HTTPException(401, "Sign in to continue", headers={"WWW-Authenticate": "Bearer"})


def current_user(db: DB, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(scheme)]):
    if credentials is None:
        raise unauthorized()
    try:
        claims = jwt.decode(credentials.credentials, settings.jwt_secret_key, algorithms=["HS256"],
                            issuer=settings.jwt_issuer, audience=settings.jwt_audience,
                            options={"require": ["sub", "sid", "exp", "iat", "iss", "aud"]})
        user_id = int(claims["sub"])
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise unauthorized() from None
    user = db.get(User, user_id)
    session = db.get(RefreshSession, claims["sid"])
    if not user or not user.is_active or not session or session.user_id != user.id or session.revoked_at or session.expires_at <= utcnow():
        raise unauthorized()
    return user


Current = Annotated[User, Depends(current_user)]


def administrator(user: Current):
    if user.role != Role.ADMIN:
        raise HTTPException(403, "Administrator access required")
    return user


def customer(user: Current):
    if user.role != Role.CUSTOMER:
        raise HTTPException(403, "Customer account required")
    return user


Admin = Annotated[User, Depends(administrator)]
Customer = Annotated[User, Depends(customer)]


