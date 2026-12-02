from datetime import timedelta
from io import BytesIO
from types import SimpleNamespace

import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from app.config import settings, today, utcnow
from app.main import app
from app.security import hasher, verify_password
from app.booking_service import validate_period
from app.storage import store_image


def test_password_hashing():
    password = "a long, unique passphrase"
    digest = hasher.hash(password)
    assert digest.startswith("$argon2id$")
    assert verify_password(password, digest)
    assert not verify_password(password + "!", digest)


@pytest.mark.parametrize("field,value", [("exp", utcnow()-timedelta(minutes=1)), ("iss", "other-api"), ("aud", "other-app")])
def test_jwt_rejects_invalid_claims(field, value):
    client = TestClient(app)
    now = utcnow()
    claims = {"iss": settings.jwt_issuer, "aud": settings.jwt_audience, "sub": "1", "sid": "test",
              "iat": now, "exp": now+timedelta(minutes=1), field: value}
    token = jwt.encode(claims, settings.jwt_secret_key, algorithm="HS256")
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer "+token}).status_code == 401


def test_csrf_and_role_assignment_rejected():
    client = TestClient(app)
    assert client.post("/api/v1/auth/refresh").status_code == 403
    response = client.post("/api/v1/auth/register", json={"role":"ADMIN"})
    assert response.status_code == 422
    assert response.headers["x-content-type-options"] == "nosniff"
    assert client.get("/api/v1/admin/dashboard").status_code == 401


def test_request_size_limit():
    client = TestClient(app)
    assert client.post("/api/v1/contact", content=b"x"*70_000).status_code == 413


def test_invalid_rental_period():
    with pytest.raises(HTTPException) as exc:
        validate_period(today()-timedelta(days=1),today())
    assert exc.value.status_code == 422
    with pytest.raises(HTTPException):
        validate_period(today(),today())
    assert validate_period(today(), today() + timedelta(days=730)) == 730


def test_upload_contents_and_bounds(tmp_path, monkeypatch):
    monkeypatch.setattr("app.storage.UPLOADS", tmp_path)
    for content in [BytesIO(b"not an image"), BytesIO(b"x" * (5*1024*1024+1))]:
        with pytest.raises(HTTPException):
            store_image(SimpleNamespace(file=content, content_type="image/png"))
    data = BytesIO()
    Image.new("RGB",(80,80)).save(data,format="PNG")
    data.seek(0)
    path = store_image(SimpleNamespace(file=data,content_type="image/png",filename="../elsewhere.png"))
    assert path.parent == tmp_path and path.suffix == ".webp"
    with Image.open(path) as image:
        assert image.size == (80,80) and image.format == "WEBP"



def test_anonymous_refresh_does_not_exhaust_sign_in_rate_limit():
    client = TestClient(app)
    headers = {"Origin": settings.frontend_url, "X-Velora-CSRF": "1"}
    for _ in range(65):
        assert client.post("/api/v1/auth/refresh", headers=headers).status_code == 401
    for _ in range(12):
        assert client.post("/api/v1/auth/login", headers=headers, json={}).status_code == 422
    assert client.post("/api/v1/auth/login", headers=headers, json={}).status_code == 429

