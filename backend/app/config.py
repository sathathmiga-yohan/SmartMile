from zoneinfo import ZoneInfo
from datetime import datetime, timezone
from pathlib import Path

from urllib.parse import urlsplit
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=Path(__file__).resolve().parents[1] / ".env", extra="ignore", hide_input_in_errors=True)
    database_url: str
    jwt_secret_key: str
    app_name: str = "VELORA"
    app_env: Literal["development", "test", "production"] = "development"
    jwt_access_token_expire_minutes: int = Field(default=15, ge=1, le=60)
    jwt_refresh_token_expire_days: int = Field(default=7, ge=1, le=30)
    jwt_issuer: str = "velora-api"
    jwt_audience: str = "velora-web"
    frontend_url: str = "http://localhost:5173"
    cookie_secure: bool = False
    app_timezone: str = "Asia/Colombo"
    app_currency: str = "LKR"


settings = Settings()
try:
    url = make_url(settings.database_url)
except Exception:
    raise ValueError("Configure a valid VELORA MySQL connection URL") from None
origin = urlsplit(settings.frontend_url)
if origin.scheme not in {"http", "https"} or not origin.hostname or origin.path or origin.query or origin.fragment or origin.username:
    raise ValueError("FRONTEND_URL must be a single HTTP or HTTPS origin without a trailing slash")
if url.drivername != "mysql+pymysql" or url.database not in {"velora_db", "velora_test_db"}:
    raise ValueError("Configure a dedicated VELORA MySQL database")
if url.database == "velora_test_db" and settings.app_env != "test":
    raise ValueError("Use the test database only in test mode")
if settings.app_env == "test" and url.database != "velora_test_db":
    raise ValueError("Test mode requires velora_test_db")
if len(settings.jwt_secret_key) < 32 or settings.jwt_secret_key.startswith("REPLACE_"):
    raise ValueError("Configure a random JWT secret of at least 32 characters")
if settings.app_env == "production" and (not settings.cookie_secure or not settings.frontend_url.startswith("https://")):
    raise ValueError("Production requires HTTPS and secure cookies")
zone = ZoneInfo(settings.app_timezone)
engine = create_engine(url, pool_pre_ping=True, hide_parameters=True, isolation_level="READ COMMITTED")
Session = sessionmaker(engine, expire_on_commit=False)
UPLOADS = Path(__file__).resolve().parents[1] / (".test-uploads" if settings.app_env == "test" else "uploads")


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def today():
    return datetime.now(zone).date()


def db_session():
    with Session() as db:
        yield db




