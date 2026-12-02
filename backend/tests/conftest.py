import os
import secrets
from uuid import uuid4

import pytest

os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = os.environ.get("VELORA_TEST_DATABASE_URL") or "mysql+pymysql://unused@localhost/velora_test_db"
os.environ["JWT_SECRET_KEY"] = secrets.token_hex(32)
os.environ["COOKIE_SECURE"] = "false"
os.environ["FRONTEND_URL"] = "http://localhost:5173"

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import Session, engine, settings
from app.main import app
from app.models import Role, User
from app.security import attempts, hasher

ORIGIN = {"Origin": settings.frontend_url, "X-Velora-CSRF": "1"}
PASSWORD = "A distinct rental password"


@pytest.fixture(autouse=True)
def clear_limiter():
    attempts.clear()


@pytest.fixture
def data_client():
    if not os.environ.get("VELORA_TEST_DATABASE_URL"):
        pytest.skip("Set VELORA_TEST_DATABASE_URL to a migrated MySQL velora_test_db")
    with engine.connect() as connection:
        assert connection.scalar(text("SELECT DATABASE()")) == "velora_test_db"
        assert connection.scalar(text("SELECT version_num FROM alembic_version")) == "0003"
    with TestClient(app) as client:
        yield client


def identity():
    suffix = uuid4().hex[:16]
    return {"full_name": "VELORA QA " + suffix, "email": f"qa-{suffix}@example.com",
            "phone_number": "+94771234567", "password": PASSWORD}


def create_user(client, admin=False):
    body = identity()
    if admin:
        with Session.begin() as db:
            db.add(User(full_name=body["full_name"], email=body["email"], phone_number=body["phone_number"],
                        password_hash=hasher.hash(body["password"]), role=Role.ADMIN))
    else:
        assert client.post("/api/v1/auth/register", json=body).status_code == 201
    response = client.post("/api/v1/auth/login", json={"email": body["email"], "password": body["password"]}, headers=ORIGIN)
    assert response.status_code == 200, response.text
    data = response.json()
    return {"Authorization": "Bearer " + data["access_token"]}, data["user"]


