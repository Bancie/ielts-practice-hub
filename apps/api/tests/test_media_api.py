from __future__ import annotations

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from conftest import TEST_PASSWORD
from ielts_api.main import app
from ielts_api.media import AUDIO_MAX_BYTES
from ielts_api.storage import ObjectHead, get_media_storage


class FakeMediaStorage:
    def __init__(self) -> None:
        self.objects: dict[str, ObjectHead] = {}
        self.upload_calls: list[dict[str, Any]] = []
        self.download_calls: list[str] = []

    def presign_upload(
        self,
        *,
        storage_key: str,
        mime_type: str,
        byte_size: int,
        expires_in: int,
    ) -> str:
        self.upload_calls.append(
            {
                "storage_key": storage_key,
                "mime_type": mime_type,
                "byte_size": byte_size,
                "expires_in": expires_in,
            }
        )
        return f"https://storage.test/upload/{storage_key}?sig=upload"

    def presign_download(self, *, storage_key: str, expires_in: int) -> str:
        self.download_calls.append(storage_key)
        return f"https://storage.test/download/{storage_key}?sig=download&exp={expires_in}"

    def head_object(self, storage_key: str) -> ObjectHead | None:
        return self.objects.get(storage_key)

    def put_object(self, storage_key: str, *, mime_type: str, byte_size: int) -> None:
        self.objects[storage_key] = ObjectHead(
            content_type=mime_type,
            content_length=byte_size,
        )


@pytest.fixture
def fake_storage() -> Iterator[FakeMediaStorage]:
    storage = FakeMediaStorage()
    app.dependency_overrides[get_media_storage] = lambda: storage
    try:
        yield storage
    finally:
        app.dependency_overrides.pop(get_media_storage, None)


@pytest.fixture
def client() -> Iterator[TestClient]:
    yield TestClient(app)


@pytest.fixture
def auth_headers(client: TestClient) -> dict[str, str]:
    response = client.post("/auth/login", json={"password": TEST_PASSWORD})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_media_routes_require_jwt(client: TestClient) -> None:
    assert client.post("/media/uploads", json={}).status_code == 401
    assert client.post("/media/downloads", json={}).status_code == 401
    assert client.get("/media/limits").status_code == 401


def test_upload_returns_presigned_put_without_credentials(
    client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    response = client.post(
        "/media/uploads",
        json={
            "purpose": "listening_audio",
            "mime_type": "audio/mpeg",
            "byte_size": 2048,
        },
        headers=auth_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["method"] == "PUT"
    assert body["headers"]["Content-Type"] == "audio/mpeg"
    assert body["storage_key"].startswith("listening/")
    assert body["storage_key"].endswith(".mp3")
    assert body["upload_url"].startswith("https://storage.test/upload/")
    assert body["expires_in"] > 0
    serialized = str(body).lower()
    assert "secret" not in serialized
    assert "aws_access_key" not in serialized
    assert fake_storage.upload_calls[0]["byte_size"] == 2048


def test_download_returns_presigned_get_for_existing_object(
    client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    uploaded = client.post(
        "/media/uploads",
        json={
            "purpose": "speaking_recording",
            "mime_type": "audio/webm",
            "byte_size": 4096,
        },
        headers=auth_headers,
    )
    storage_key = uploaded.json()["storage_key"]
    fake_storage.put_object(storage_key, mime_type="audio/webm", byte_size=4096)

    response = client.post(
        "/media/downloads",
        json={"storage_key": storage_key},
        headers=auth_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["storage_key"] == storage_key
    assert body["download_url"].startswith("https://storage.test/download/")
    assert "secret" not in str(body).lower()


def test_download_missing_object_returns_404(
    client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    response = client.post(
        "/media/downloads",
        json={"storage_key": "listening/550e8400-e29b-41d4-a716-446655440000.mp3"},
        headers=auth_headers,
    )
    assert response.status_code == 404
    assert fake_storage.download_calls == []


def test_upload_rejects_disallowed_mime_type(
    client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    response = client.post(
        "/media/uploads",
        json={
            "purpose": "listening_audio",
            "mime_type": "audio/wav",
            "byte_size": 2048,
        },
        headers=auth_headers,
    )
    assert response.status_code == 422
    assert fake_storage.upload_calls == []


def test_upload_rejects_oversized_file(
    client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    response = client.post(
        "/media/uploads",
        json={
            "purpose": "listening_audio",
            "mime_type": "audio/mpeg",
            "byte_size": AUDIO_MAX_BYTES + 1,
        },
        headers=auth_headers,
    )
    assert response.status_code == 422
    assert fake_storage.upload_calls == []


def test_limits_endpoint_lists_allowed_types_and_sizes(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = client.get("/media/limits", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()
    listening = body["listening_audio"]
    assert "audio/mpeg" in listening["mime_types"]
    assert "audio/wav" not in listening["mime_types"]
    assert listening["max_bytes"] == AUDIO_MAX_BYTES
    assert "audio/webm" in body["speaking_recording"]["mime_types"]
    assert "image/png" in body["image"]["mime_types"]
