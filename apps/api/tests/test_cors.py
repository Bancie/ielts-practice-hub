from __future__ import annotations

from fastapi.testclient import TestClient

from ielts_api.main import create_app

ALLOWED_ORIGIN = "http://127.0.0.1:5173"
OTHER_ALLOWED_ORIGIN = "https://ielts-web.example.railway.app"
BLOCKED_ORIGIN = "https://evil.example"


def cors_client(monkeypatch, origins: str) -> TestClient:
    monkeypatch.setenv("CORS_ORIGINS", origins)
    return TestClient(create_app())


def test_cors_allows_configured_local_origin(monkeypatch) -> None:
    client = cors_client(
        monkeypatch,
        f"{ALLOWED_ORIGIN},http://localhost:5173,{OTHER_ALLOWED_ORIGIN}",
    )

    response = client.get("/health", headers={"Origin": ALLOWED_ORIGIN})

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == ALLOWED_ORIGIN


def test_cors_allows_configured_railway_origin(monkeypatch) -> None:
    client = cors_client(
        monkeypatch,
        f"{ALLOWED_ORIGIN},{OTHER_ALLOWED_ORIGIN}",
    )

    response = client.get("/health", headers={"Origin": OTHER_ALLOWED_ORIGIN})

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == OTHER_ALLOWED_ORIGIN


def test_cors_rejects_unknown_origin(monkeypatch) -> None:
    client = cors_client(monkeypatch, ALLOWED_ORIGIN)

    response = client.get("/health", headers={"Origin": BLOCKED_ORIGIN})

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") != BLOCKED_ORIGIN
    assert "access-control-allow-origin" not in response.headers


def test_cors_preflight_allows_configured_origin(monkeypatch) -> None:
    client = cors_client(monkeypatch, ALLOWED_ORIGIN)

    response = client.options(
        "/schema/v1",
        headers={
            "Origin": ALLOWED_ORIGIN,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == ALLOWED_ORIGIN
    allow_headers = response.headers.get("access-control-allow-headers", "").lower()
    assert "authorization" in allow_headers


def test_cors_preflight_rejects_unknown_origin(monkeypatch) -> None:
    client = cors_client(monkeypatch, ALLOWED_ORIGIN)

    response = client.options(
        "/schema/v1",
        headers={
            "Origin": BLOCKED_ORIGIN,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )

    assert response.status_code == 400
    assert response.headers.get("access-control-allow-origin") != BLOCKED_ORIGIN
