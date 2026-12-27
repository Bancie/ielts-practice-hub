from __future__ import annotations

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient

from conftest import TEST_AUTH_SECRET, TEST_PASSWORD
from ielts_api.main import app

TEST_SECRET = TEST_AUTH_SECRET


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def login(client: TestClient, password: str = TEST_PASSWORD):
    return client.post("/auth/login", json={"password": password})


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_login_with_correct_password_returns_bearer_token(client: TestClient) -> None:
    response = login(client)

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert isinstance(body["access_token"], str)
    assert body["access_token"]

    payload = jwt.decode(body["access_token"], TEST_SECRET, algorithms=["HS256"])
    assert payload["sub"] == "owner"
    assert "exp" in payload


def test_login_with_wrong_password_is_rejected(client: TestClient) -> None:
    response = login(client, password="wrong-password")

    assert response.status_code == 401
    assert "access_token" not in response.json()


def test_health_stays_public(client: TestClient) -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_protected_route_requires_token(client: TestClient) -> None:
    response = client.get("/schema/v1")

    assert response.status_code == 401
    assert response.headers.get("www-authenticate") == "Bearer"


def test_protected_route_accepts_valid_token(client: TestClient) -> None:
    token = login(client).json()["access_token"]
    response = client.get("/schema/v1", headers=bearer(token))

    assert response.status_code == 200
    assert "skills" in response.json()


def test_protected_route_rejects_invalid_token(client: TestClient) -> None:
    response = client.get("/schema/v1", headers=bearer("not-a-valid-token"))

    assert response.status_code == 401


def test_protected_route_rejects_expired_token(client: TestClient) -> None:
    expired = jwt.encode(
        {
            "sub": "owner",
            "iat": datetime.now(UTC) - timedelta(hours=2),
            "exp": datetime.now(UTC) - timedelta(hours=1),
        },
        TEST_SECRET,
        algorithm="HS256",
    )
    response = client.get("/schema/v1", headers=bearer(expired))

    assert response.status_code == 401


def test_protected_route_rejects_token_signed_with_other_secret(client: TestClient) -> None:
    forged = jwt.encode(
        {
            "sub": "owner",
            "exp": datetime.now(UTC) + timedelta(hours=1),
        },
        "some-other-secret-that-is-long-enough",
        algorithm="HS256",
    )
    response = client.get("/schema/v1", headers=bearer(forged))

    assert response.status_code == 401


def test_openapi_docs_require_token(client: TestClient) -> None:
    response = client.get("/openapi.json")

    assert response.status_code == 401
