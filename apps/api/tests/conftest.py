from __future__ import annotations

import json
import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import bcrypt
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from ielts_api.db.session import get_database_url
from ielts_api.main import app

FIXTURES = Path(__file__).parent / "fixtures"
API_ROOT = Path(__file__).resolve().parents[1]

TEST_PASSWORD = "test-password-not-for-production"
TEST_AUTH_SECRET = "test-auth-secret-not-for-production-use"
TEST_CORS_ORIGINS = "http://127.0.0.1:5173,http://localhost:5173"

# Force isolated test credentials so a developer's local AUTH_* env cannot leak in.
os.environ["AUTH_SECRET"] = TEST_AUTH_SECRET
os.environ["AUTH_PASSWORD_HASH"] = bcrypt.hashpw(
    TEST_PASSWORD.encode("utf-8"),
    bcrypt.gensalt(),
).decode("utf-8")
os.environ["CORS_ORIGINS"] = TEST_CORS_ORIGINS


def load_fixture(name: str) -> dict[str, Any]:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "db: tests that need DATABASE_URL and migrated tables")


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    if os.environ.get("DATABASE_URL"):
        return
    if os.environ.get("IELTS_REQUIRE_DB") == "1":
        raise pytest.UsageError("DATABASE_URL must be set when IELTS_REQUIRE_DB=1")
    skip_db = pytest.mark.skip(reason="DATABASE_URL is not set")
    for item in items:
        if "db" in item.keywords:
            item.add_marker(skip_db)


@pytest.fixture
def listening_valid() -> dict[str, Any]:
    return load_fixture("listening_valid.json")


@pytest.fixture
def reading_valid() -> dict[str, Any]:
    return load_fixture("reading_valid.json")


@pytest.fixture
def writing_valid() -> dict[str, Any]:
    return load_fixture("writing_valid.json")


@pytest.fixture
def speaking_valid() -> dict[str, Any]:
    return load_fixture("speaking_valid.json")


@pytest.fixture(scope="session")
def db_engine() -> Iterator[Engine]:
    engine = create_engine(get_database_url(), pool_pre_ping=True)
    alembic_cfg = Config(str(API_ROOT / "alembic.ini"))
    command.upgrade(alembic_cfg, "head")
    yield engine
    engine.dispose()


@pytest.fixture
def db_session(db_engine: Engine) -> Iterator[Session]:
    connection = db_engine.connect()
    transaction = connection.begin()
    session = sessionmaker(
        bind=connection,
        expire_on_commit=False,
        join_transaction_mode="create_savepoint",
    )()
    try:
        yield session
    finally:
        session.close()
        if transaction.is_active:
            transaction.rollback()
        connection.close()


@pytest.fixture
def db_inspector(db_engine: Engine) -> Iterator[Any]:
    from sqlalchemy import inspect

    yield inspect(db_engine)


@pytest.fixture
def api_client(db_session: Session) -> Iterator[TestClient]:
    from ielts_api.db.session import get_db

    def override_get_db() -> Iterator[Session]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def auth_headers(api_client: TestClient) -> dict[str, str]:
    response = api_client.post("/auth/login", json={"password": TEST_PASSWORD})
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def fetch_enum_labels(engine: Engine, enum_name: str) -> list[str]:
    query = text(
        """
        SELECT e.enumlabel
        FROM pg_type t
        JOIN pg_enum e ON t.oid = e.enumtypid
        WHERE t.typname = :enum_name
        ORDER BY e.enumsortorder
        """
    )
    with engine.connect() as connection:
        return list(connection.scalars(query, {"enum_name": enum_name}))
