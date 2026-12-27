from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from conftest import TEST_PASSWORD
from ielts_api.main import app
from ielts_api.storage import LocalMediaStorage, get_media_storage, get_optional_media_storage


@pytest.fixture
def local_storage(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[LocalMediaStorage]:
    monkeypatch.setenv("LOCAL_MEDIA_DIR", str(tmp_path))
    monkeypatch.delenv("AWS_ACCESS_KEY_ID", raising=False)
    monkeypatch.delenv("AWS_SECRET_ACCESS_KEY", raising=False)
    monkeypatch.delenv("AWS_ENDPOINT_URL_S3", raising=False)
    monkeypatch.delenv("AWS_REGION", raising=False)
    storage = LocalMediaStorage(tmp_path)
    app.dependency_overrides[get_media_storage] = lambda: storage
    app.dependency_overrides[get_optional_media_storage] = lambda: storage
    try:
        yield storage
    finally:
        app.dependency_overrides.pop(get_media_storage, None)
        app.dependency_overrides.pop(get_optional_media_storage, None)


@pytest.fixture
def client() -> Iterator[TestClient]:
    yield TestClient(app)


@pytest.fixture
def auth_headers(client: TestClient) -> dict[str, str]:
    response = client.post("/auth/login", json={"password": TEST_PASSWORD})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_local_media_upload_put_and_head(
    client: TestClient,
    auth_headers: dict[str, str],
    local_storage: LocalMediaStorage,
) -> None:
    created = client.post(
        "/media/uploads",
        json={
            "purpose": "speaking_recording",
            "mime_type": "audio/webm",
            "byte_size": 12,
        },
        headers=auth_headers,
    )
    assert created.status_code == 200
    body = created.json()
    stored = client.put(
        f"/media/objects/{body['storage_key']}",
        content=b"opus-bytes!!",
        headers={**auth_headers, "Content-Type": "audio/webm"},
    )
    assert stored.status_code == 200
    head = local_storage.head_object(body["storage_key"])
    assert head is not None
    assert head.content_length == 12
    assert head.content_type == "audio/webm"
