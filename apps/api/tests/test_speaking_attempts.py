from __future__ import annotations

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from helpers import speaking_document
from ielts_api.main import app
from ielts_api.media import SPEAKING_MAX_BYTES
from ielts_api.storage import get_optional_media_storage
from test_media_api import FakeMediaStorage

pytestmark = pytest.mark.db

PART1_KEY = "speaking/550e8400-e29b-41d4-a716-446655440011.webm"
PART1_B_KEY = "speaking/550e8400-e29b-41d4-a716-446655440012.webm"
PART2_KEY = "speaking/550e8400-e29b-41d4-a716-446655440013.webm"
PART3_KEY = "speaking/550e8400-e29b-41d4-a716-446655440014.webm"
PART3_B_KEY = "speaking/550e8400-e29b-41d4-a716-446655440015.webm"


@pytest.fixture
def fake_storage() -> Iterator[FakeMediaStorage]:
    storage = FakeMediaStorage()
    for key in (PART1_KEY, PART1_B_KEY, PART2_KEY, PART3_KEY, PART3_B_KEY):
        storage.put_object(key, mime_type="audio/webm", byte_size=4096)
    app.dependency_overrides[get_optional_media_storage] = lambda: storage
    try:
        yield storage
    finally:
        app.dependency_overrides.pop(get_optional_media_storage, None)


def _recording(
    storage_key: str,
    *,
    duration_sec: int = 40,
    byte_size: int = 4096,
) -> dict[str, Any]:
    return {
        "storage_key": storage_key,
        "duration_sec": duration_sec,
        "mime_type": "audio/webm",
        "byte_size": byte_size,
    }


def _complete_answers() -> dict[str, Any]:
    return {
        "part1": [
            {"prompt_index": 0, **_recording(PART1_KEY, duration_sec=35)},
            {"prompt_index": 1, **_recording(PART1_B_KEY, duration_sec=42)},
        ],
        "part2": {
            "notes": "Useful website notes.",
            **_recording(PART2_KEY, duration_sec=110),
        },
        "part3": [
            {"prompt_index": 0, **_recording(PART3_KEY, duration_sec=50)},
            {"prompt_index": 1, **_recording(PART3_B_KEY, duration_sec=48)},
        ],
    }


def _media_refs() -> dict[str, Any]:
    return {
        "recordings": [
            {"part": "part1", "index": 0, "storage_key": PART1_KEY, "mime_type": "audio/webm"},
            {"part": "part1", "index": 1, "storage_key": PART1_B_KEY, "mime_type": "audio/webm"},
            {"part": "part2", "storage_key": PART2_KEY, "mime_type": "audio/webm"},
            {"part": "part3", "index": 0, "storage_key": PART3_KEY, "mime_type": "audio/webm"},
            {"part": "part3", "index": 1, "storage_key": PART3_B_KEY, "mime_type": "audio/webm"},
        ]
    }


def _start_speaking_attempt(
    api_client: TestClient,
    auth_headers: dict[str, str],
    slug: str,
) -> str:
    created = api_client.post(
        "/tests",
        json={"document": speaking_document(slug=slug), "status": "published"},
        headers=auth_headers,
    )
    assert created.status_code == 201
    started = api_client.post(f"/tests/{created.json()['id']}/attempts", headers=auth_headers)
    assert started.status_code == 201
    return started.json()["id"]


def test_speaking_autosave_persists_recordings_and_media_refs(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    attempt_id = _start_speaking_attempt(api_client, auth_headers, "autosave-speaking-001")
    answers = {
        "part1": [{"prompt_index": 0, **_recording(PART1_KEY)}],
        "part2": {"notes": "Prep notes"},
    }
    saved = api_client.patch(
        f"/attempts/{attempt_id}",
        json={
            "answers": answers,
            "media_refs": {
                "recordings": [
                    {
                        "part": "part1",
                        "index": 0,
                        "storage_key": PART1_KEY,
                        "mime_type": "audio/webm",
                    }
                ]
            },
        },
        headers=auth_headers,
    )
    assert saved.status_code == 200
    assert saved.json()["answers"]["part2"]["notes"] == "Prep notes"
    assert saved.json()["media_refs"]["recordings"][0]["storage_key"] == PART1_KEY
    assert fake_storage.head_object(PART1_KEY) is not None

    reloaded = api_client.get(f"/attempts/{attempt_id}", headers=auth_headers)
    assert reloaded.json()["answers"]["part1"][0]["storage_key"] == PART1_KEY
    assert reloaded.json()["status"] == "in_progress"


def test_speaking_submit_marks_attempt_for_review(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    attempt_id = _start_speaking_attempt(api_client, auth_headers, "review-speaking-001")
    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={"answers": _complete_answers(), "media_refs": _media_refs()},
        headers=auth_headers,
    )
    assert submitted.status_code == 200
    body = submitted.json()
    assert body["status"] == "submitted"
    assert body["raw_score"] is None
    assert body["band_score"] is None
    assert body["submitted_at"] is not None
    assert body["answers"]["part2"]["storage_key"] == PART2_KEY
    assert body["media_refs"]["recordings"][2]["storage_key"] == PART2_KEY
    assert fake_storage.head_object(PART2_KEY) is not None

    locked = api_client.patch(
        f"/attempts/{attempt_id}",
        json={"answers": {"part2": {"notes": "changed"}}},
        headers=auth_headers,
    )
    assert locked.status_code == 409


def test_speaking_submit_requires_recordings_for_every_prompt(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    attempt_id = _start_speaking_attempt(api_client, auth_headers, "incomplete-speaking-001")
    response = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={
            "answers": {
                "part1": [{"prompt_index": 0, **_recording(PART1_KEY)}],
                "part2": {"notes": "Only notes"},
            }
        },
        headers=auth_headers,
    )
    assert response.status_code == 422
    assert "record" in str(response.json()).lower()


def test_speaking_answers_reject_uncompressed_or_oversized_recordings(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    attempt_id = _start_speaking_attempt(api_client, auth_headers, "invalid-speaking-001")
    wav = api_client.patch(
        f"/attempts/{attempt_id}",
        json={
            "answers": {
                "part1": [
                    {
                        "prompt_index": 0,
                        "storage_key": PART1_KEY,
                        "duration_sec": 12,
                        "mime_type": "audio/wav",
                        "byte_size": 4096,
                    }
                ]
            }
        },
        headers=auth_headers,
    )
    assert wav.status_code == 422

    oversized = api_client.patch(
        f"/attempts/{attempt_id}",
        json={
            "answers": {
                "part2": {
                    **_recording(PART2_KEY, byte_size=SPEAKING_MAX_BYTES + 1),
                }
            }
        },
        headers=auth_headers,
    )
    assert oversized.status_code == 422


def test_speaking_answers_reject_unknown_keys(
    api_client: TestClient,
    auth_headers: dict[str, str],
    fake_storage: FakeMediaStorage,
) -> None:
    attempt_id = _start_speaking_attempt(api_client, auth_headers, "extra-speaking-001")
    response = api_client.patch(
        f"/attempts/{attempt_id}",
        json={"answers": {"part4": []}},
        headers=auth_headers,
    )
    assert response.status_code == 422
