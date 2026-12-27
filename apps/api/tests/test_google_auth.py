from __future__ import annotations

from collections.abc import Iterator, Mapping
from typing import Any

import jwt
import pytest
from fastapi.testclient import TestClient

from conftest import TEST_AUTH_SECRET
from ielts_api.main import app, get_google_token_verifier

TEST_GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com"
ALLOWED_EMAIL = "owner@example.com"
DISALLOWED_EMAIL = "stranger@example.com"
BOT_TOKEN = "bot-api-token-not-for-production"
UNAUTHORIZED_GOOGLE_MESSAGE = (
    "This Google account is not authorized to access IELTS Practice Hub."
)


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def google_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "iss": "https://accounts.google.com",
        "aud": TEST_GOOGLE_CLIENT_ID,
        "email": ALLOWED_EMAIL,
        "email_verified": True,
        "sub": "google-subject-1",
    }
    payload.update(overrides)
    return payload


@pytest.fixture
def client() -> Iterator[TestClient]:
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def google_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GOOGLE_CLIENT_ID", TEST_GOOGLE_CLIENT_ID)
    monkeypatch.setenv("ALLOWED_EMAILS", f" {ALLOWED_EMAIL.upper()} , other@example.com ")


def override_verifier(payload: Mapping[str, Any] | Exception) -> None:
    def verifier(credential: str) -> Mapping[str, Any]:
        assert credential
        if isinstance(payload, Exception):
            raise payload
        return payload

    app.dependency_overrides[get_google_token_verifier] = lambda: verifier


def test_auth_config_is_public_and_reports_password_only(client: TestClient) -> None:
    response = client.get("/auth/config")

    assert response.status_code == 200
    assert response.json() == {
        "google_enabled": False,
        "google_client_id": None,
        "password_enabled": True,
    }


def test_auth_config_enables_google_when_client_and_allowlist_are_set(
    client: TestClient,
    google_env: None,
) -> None:
    response = client.get("/auth/config")

    assert response.status_code == 200
    body = response.json()
    assert body["google_enabled"] is True
    assert body["google_client_id"] == TEST_GOOGLE_CLIENT_ID
    assert body["password_enabled"] is True


def test_auth_config_hides_google_when_allowlist_is_empty(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GOOGLE_CLIENT_ID", TEST_GOOGLE_CLIENT_ID)
    monkeypatch.setenv("ALLOWED_EMAILS", "  ,  ")

    response = client.get("/auth/config")

    assert response.status_code == 200
    assert response.json()["google_enabled"] is False
    assert response.json()["google_client_id"] is None


def test_auth_config_disables_password_when_hash_is_empty(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AUTH_PASSWORD_HASH", "")

    response = client.get("/auth/config")

    assert response.status_code == 200
    assert response.json()["password_enabled"] is False


def test_google_login_issues_jwt_for_allowed_email(
    client: TestClient,
    google_env: None,
) -> None:
    override_verifier(google_payload(email=" Owner@Example.COM "))

    response = client.post("/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert isinstance(body["access_token"], str)
    assert body["access_token"]
    assert isinstance(body["expires_in"], int)
    assert body["expires_in"] > 0

    payload = jwt.decode(body["access_token"], TEST_AUTH_SECRET, algorithms=["HS256"])
    assert payload["sub"] == "owner"

    protected = client.get("/schema/v1", headers=bearer(body["access_token"]))
    assert protected.status_code == 200


def test_google_login_rejects_disallowed_email(
    client: TestClient,
    google_env: None,
) -> None:
    override_verifier(google_payload(email=DISALLOWED_EMAIL))

    response = client.post("/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code == 403
    assert response.json()["detail"] == UNAUTHORIZED_GOOGLE_MESSAGE
    assert "access_token" not in response.json()


def test_google_login_rejects_unverified_email(
    client: TestClient,
    google_env: None,
) -> None:
    override_verifier(google_payload(email_verified=False))

    response = client.post("/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code == 401
    assert "access_token" not in response.json()


def test_google_login_rejects_invalid_issuer(
    client: TestClient,
    google_env: None,
) -> None:
    override_verifier(google_payload(iss="https://evil.example"))

    response = client.post("/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code == 401


def test_google_login_rejects_invalid_token(
    client: TestClient,
    google_env: None,
) -> None:
    override_verifier(ValueError("Token used too late"))

    response = client.post("/auth/google", json={"credential": "not-a-google-token"})

    assert response.status_code == 401
    assert response.headers.get("www-authenticate") == "Bearer"


def test_google_login_is_unavailable_when_not_configured(client: TestClient) -> None:
    response = client.post("/auth/google", json={"credential": "valid-google-id-token"})

    assert response.status_code in {400, 503}


def test_password_login_is_rejected_when_hash_is_empty(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AUTH_PASSWORD_HASH", "")

    response = client.post("/auth/login", json={"password": "anything"})

    assert response.status_code in {403, 404}
    assert "access_token" not in response.json()


def test_password_login_still_works_when_hash_is_set(client: TestClient) -> None:
    from conftest import TEST_PASSWORD

    response = client.post("/auth/login", json={"password": TEST_PASSWORD})

    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"
    assert response.json()["access_token"]


def test_bot_api_token_is_accepted_as_bearer(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("BOT_API_TOKEN", BOT_TOKEN)

    response = client.get("/schema/v1", headers=bearer(BOT_TOKEN))

    assert response.status_code == 200
    assert "skills" in response.json()


@pytest.mark.db
def test_bot_api_token_can_call_review_and_attempt_routes(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("BOT_API_TOKEN", BOT_TOKEN)
    fake_id = "00000000-0000-0000-0000-000000000001"

    reviews = api_client.get("/reviews", headers=bearer(BOT_TOKEN))
    attempt = api_client.get(f"/attempts/{fake_id}", headers=bearer(BOT_TOKEN))
    review = api_client.get(f"/attempts/{fake_id}/review", headers=bearer(BOT_TOKEN))

    assert reviews.status_code == 200
    assert attempt.status_code == 404
    assert review.status_code == 404


def test_bot_api_token_rejects_wrong_secret(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("BOT_API_TOKEN", BOT_TOKEN)

    response = client.get("/schema/v1", headers=bearer("wrong-bot-token"))

    assert response.status_code == 401


def test_jwt_still_authenticates_when_bot_token_is_configured(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from conftest import TEST_PASSWORD

    monkeypatch.setenv("BOT_API_TOKEN", BOT_TOKEN)
    token = client.post("/auth/login", json={"password": TEST_PASSWORD}).json()["access_token"]

    response = client.get("/schema/v1", headers=bearer(token))

    assert response.status_code == 200
