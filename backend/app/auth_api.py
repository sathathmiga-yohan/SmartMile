from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select

from .config import settings, utcnow
from .models import User
from .repository import commit_unique
from .schemas import SessionResponse, UserCreate, UserLogin, UserResponse, UserUpdate
from .security import COOKIE, COOKIE_PATH, Current, DB, cookie_csrf, cookie_session, hasher, issue, rate_limit, unauthorized, verify_password


auth = APIRouter(prefix="/auth", tags=["authentication"])
users = APIRouter(prefix="/users", tags=["profile"])
cookie_checks = [Depends(rate_limit), Depends(cookie_csrf)]


@auth.post("/register", response_model=UserResponse, status_code=201, dependencies=[Depends(rate_limit)])
def register(body: UserCreate, db: DB):
    user = User(full_name=body.full_name.strip(), email=body.email.casefold(),
                phone_number=body.phone_number, password_hash=hasher.hash(body.password))
    db.add(user)
    commit_unique(db, "An account already uses this email")
    return user


@auth.post("/login", response_model=SessionResponse, dependencies=cookie_checks)
def login(body: UserLogin, db: DB, response: Response):
    user = db.scalar(select(User).where(User.email == body.email.casefold()))
    valid = verify_password(body.password, user.password_hash if user else None)
    if not valid or user is None or not user.is_active:
        raise HTTPException(401, "Email or password is incorrect")
    user = db.scalar(select(User).where(User.id == user.id).with_for_update().execution_options(populate_existing=True))
    if not user.is_active:
        raise unauthorized()
    return issue(db, user, response)


@auth.post("/refresh", response_model=SessionResponse, dependencies=cookie_checks)
def refresh(db: DB, request: Request, response: Response):
    user, session = cookie_session(request, db)
    if not user or not user.is_active or not session or session.revoked_at or session.expires_at <= utcnow():
        raise unauthorized()
    session.revoked_at = utcnow()
    return issue(db, user, response)


@auth.post("/logout", status_code=204, dependencies=cookie_checks)
def logout(db: DB, request: Request, response: Response):
    _, session = cookie_session(request, db)
    if session and not session.revoked_at:
        session.revoked_at = utcnow()
        db.commit()
    response.delete_cookie(COOKIE, path=COOKIE_PATH, httponly=True, secure=settings.cookie_secure, samesite="lax")


@auth.get("/me", response_model=UserResponse)
@users.get("/me", response_model=UserResponse)
def me(user: Current):
    return user


@users.patch("/me", response_model=UserResponse)
def update_profile(body: UserUpdate, user: Current, db: DB):
    user.full_name = body.full_name
    user.phone_number = body.phone_number
    db.commit()
    return user

