from __future__ import annotations

from collections.abc import Iterator
from copy import deepcopy
from typing import Any

import pytest
from fastapi.testclient import TestClient

from conftest import load_fixture
from ielts_api.main import app
from ielts_api.storage import get_optional_media_storage
from test_media_api import FakeMediaStorage

pytestmark = pytest.mark.db

LISTENING_KEY = "listening/550e8400-e29b-41d4-a716-446655440000.mp3"
SPEAKING_KEY = "speaking/550e8400-e29b-41d4-a716-446655440001.webm"
IMAGE_KEY = "images/550e8400-e29b-41d4-a716-446655440002.png"


@pytest.fixture
def fake_storage() -> Iterator[FakeMediaStorage]:
    storage = FakeMediaStorage()
    storage.put_object(LISTENING_KEY, mime_type="audio/mpeg", byte_size=2048)
    storage.put_object(SPEAKING_KEY, mime_type="audio/webm", byte_size=4096)
    storage.put_object(IMAGE_KEY, mime_type="image/png", byte_size=1024)
    app.dependency_overrides[get_optional_media_storage] = lambda: storage
    try:
        yield storage
    finally:
        app.dependency_overrides.pop(get_optional_media_storage, None)


def _listening_document(*, slug: str, audio_url: str) -> dict[str, Any]:
    payload = deepcopy(load_fixture("listening_valid.json"))
    payload["meta"]["id"] = slug
    for part in payload["listening"]["parts"]:
        part["audio"]["url"] = audio_url
        part["audio"]["storage_key"] = audio_url if audio_url.startswith("listening/") else None
        if part["audio"]["storage_key"] is None:
            part["audio"].pop("storage_key")
    return payload


def test_create_listening_test_accepts_stored_audio_key(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    response = api_client.post(
        "/tests",
        json={
            "document": _listening_document(slug="stored-listening-001", audio_url=LISTENING_KEY),
            "media_refs": {"items": [{"storage_key": LISTENING_KEY, "mime_type": "audio/mpeg"}]},
        },
        headers=auth_headers,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["payload"]["listening"]["parts"][0]["audio"]["url"] == LISTENING_KEY
    assert body["media_refs"]["items"][0]["storage_key"] == LISTENING_KEY
    assert fake_storage.head_object(LISTENING_KEY) is not None


def test_create_test_rejects_missing_storage_object(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    missing = "listening/550e8400-e29b-41d4-a716-446655440099.mp3"
    response = api_client.post(
        "/tests",
        json={"document": _listening_document(slug="missing-listening-001", audio_url=missing)},
        headers=auth_headers,
    )
    assert response.status_code == 422
    assert "storage" in str(response.json()).lower() or "media" in str(response.json()).lower()


def test_create_test_rejects_javascript_media_url(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    payload = deepcopy(load_fixture("writing_valid.json"))
    payload["meta"]["id"] = "bad-writing-media-001"
    payload["writing"]["task1"]["image_url"] = "javascript:alert(1)"
    response = api_client.post(
        "/tests",
        json={"document": payload},
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_create_test_rejects_oversized_stored_object(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    fake_storage.put_object(
        LISTENING_KEY,
        mime_type="audio/mpeg",
        byte_size=50_000_000,
    )
    response = api_client.post(
        "/tests",
        json={"document": _listening_document(slug="huge-listening-001", audio_url=LISTENING_KEY)},
        headers=auth_headers,
    )
    assert response.status_code == 422


def test_create_writing_test_still_accepts_https_and_relative_images(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    payload = deepcopy(load_fixture("writing_valid.json"))
    payload["meta"]["id"] = "https-writing-media-001"
    https_created = api_client.post(
        "/tests",
        json={"document": payload},
        headers=auth_headers,
    )
    assert https_created.status_code == 201

    payload["meta"]["id"] = "relative-writing-media-001"
    payload["writing"]["task1"]["image_url"] = "/sample-charts/library-visits.svg"
    relative_created = api_client.post(
        "/tests",
        json={"document": payload},
        headers=auth_headers,
    )
    assert relative_created.status_code == 201


def test_attempt_autosave_rejects_invalid_media_refs(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    document = deepcopy(load_fixture("writing_valid.json"))
    document["meta"]["id"] = "media-attempt-writing"
    created = api_client.post(
        "/tests",
        json={"document": document, "status": "published"},
        headers=auth_headers,
    )
    assert created.status_code == 201
    started = api_client.post(
        f"/tests/{created.json()['id']}/attempts",
        headers=auth_headers,
    )
    attempt_id = started.json()["id"]

    rejected = api_client.patch(
        f"/attempts/{attempt_id}",
        json={
            "answers": {"task1": "Draft.", "task2": "Draft."},
            "media_refs": {"items": [{"storage_key": "listening/../../secret.mp3"}]},
        },
        headers=auth_headers,
    )
    assert rejected.status_code == 422

    saved = api_client.patch(
        f"/attempts/{attempt_id}",
        json={
            "answers": {"task1": "Draft.", "task2": "Draft."},
            "media_refs": {"items": [{"storage_key": SPEAKING_KEY}]},
        },
        headers=auth_headers,
    )
    assert saved.status_code == 200
    assert saved.json()["media_refs"]["items"][0]["storage_key"] == SPEAKING_KEY
    assert saved.json()["answers"] == {"task1": "Draft.", "task2": "Draft."}
