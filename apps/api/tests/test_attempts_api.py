from __future__ import annotations

from copy import deepcopy

import pytest
from fastapi.testclient import TestClient

from conftest import load_fixture
from helpers import (
    listening_answer_key,
    listening_document,
    reading_answer_key,
    reading_document,
    writing_document,
)

pytestmark = pytest.mark.db


def _create_published_reading(
    api_client: TestClient,
    auth_headers: dict[str, str],
    slug: str,
) -> dict:
    response = api_client.post(
        "/tests",
        json={"document": reading_document(slug=slug), "status": "published"},
        headers=auth_headers,
    )
    assert response.status_code == 201
    return response.json()


def _create_published_writing(
    api_client: TestClient,
    auth_headers: dict[str, str],
    slug: str,
) -> dict:
    response = api_client.post(
        "/tests",
        json={"document": writing_document(slug=slug), "status": "published"},
        headers=auth_headers,
    )
    assert response.status_code == 201
    return response.json()


def _create_published_listening(
    api_client: TestClient,
    auth_headers: dict[str, str],
    slug: str,
    *,
    question_count: int = 4,
) -> dict:
    response = api_client.post(
        "/tests",
        json={
            "document": listening_document(slug=slug, question_count=question_count),
            "status": "published",
        },
        headers=auth_headers,
    )
    assert response.status_code == 201
    return response.json()


def test_attempt_routes_require_jwt(api_client: TestClient) -> None:
    fake_id = "00000000-0000-0000-0000-000000000001"
    assert api_client.post(f"/tests/{fake_id}/attempts").status_code == 401
    assert api_client.get(f"/attempts/{fake_id}").status_code == 401
    assert api_client.patch(f"/attempts/{fake_id}", json={"answers": {}}).status_code == 401
    assert api_client.post(f"/attempts/{fake_id}/submit").status_code == 401


def test_cannot_start_attempt_on_draft_test(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    created = api_client.post(
        "/tests",
        json={"document": reading_document(slug="draft-attempt-reading")},
        headers=auth_headers,
    )
    response = api_client.post(
        f"/tests/{created.json()['id']}/attempts",
        headers=auth_headers,
    )
    assert response.status_code == 409


def test_autosave_persists_and_reload_returns_draft(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    test = _create_published_reading(api_client, auth_headers, "autosave-reading-001")
    started = api_client.post(f"/tests/{test['id']}/attempts", headers=auth_headers)
    assert started.status_code == 201
    attempt_id = started.json()["id"]
    assert started.json()["status"] == "in_progress"
    assert started.json()["answers"] == {}
    assert "answer_key" not in str(started.json()["test"]["payload"])

    saved = api_client.patch(
        f"/attempts/{attempt_id}",
        json={"answers": {"1": "TRUE", "2": "iii"}},
        headers=auth_headers,
    )
    assert saved.status_code == 200
    assert saved.json()["answers"] == {"1": "TRUE", "2": "iii"}
    assert saved.json()["status"] == "in_progress"

    reloaded = api_client.get(f"/attempts/{attempt_id}", headers=auth_headers)
    assert reloaded.status_code == 200
    assert reloaded.json()["answers"] == {"1": "TRUE", "2": "iii"}
    assert reloaded.json()["status"] == "in_progress"


def test_reading_submit_grades_and_locks_attempt(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    document = reading_document(slug="grade-reading-001")
    created = api_client.post(
        "/tests",
        json={"document": document, "status": "published"},
        headers=auth_headers,
    )
    started = api_client.post(f"/tests/{created.json()['id']}/attempts", headers=auth_headers)
    attempt_id = started.json()["id"]
    answers = reading_answer_key(document)
    answers["1"] = "  t "
    answers["3"] = "Water Temperature"

    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={"answers": answers},
        headers=auth_headers,
    )
    assert submitted.status_code == 200
    body = submitted.json()
    assert body["status"] == "reviewed"
    assert body["raw_score"] == 40
    assert body["band_score"] == 9.0
    assert body["submitted_at"] is not None

    locked = api_client.patch(
        f"/attempts/{attempt_id}",
        json={"answers": {"1": "FALSE"}},
        headers=auth_headers,
    )
    assert locked.status_code == 409


def test_writing_submit_marks_attempt_for_review(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    test = _create_published_writing(api_client, auth_headers, "review-writing-001")
    started = api_client.post(f"/tests/{test['id']}/attempts", headers=auth_headers)
    attempt_id = started.json()["id"]

    api_client.patch(
        f"/attempts/{attempt_id}",
        json={"answers": {"task1": "Draft task one.", "task2": "Draft task two."}},
        headers=auth_headers,
    )
    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={
            "answers": {
                "task1": "Final task one essay about the synthetic chart.",
                "task2": "Final task two essay about studying alone.",
            }
        },
        headers=auth_headers,
    )
    assert submitted.status_code == 200
    body = submitted.json()
    assert body["status"] == "submitted"
    assert body["raw_score"] is None
    assert body["band_score"] is None
    assert body["answers"]["task1"].startswith("Final task one")
    assert body["submitted_at"] is not None

    reloaded = api_client.get(f"/attempts/{attempt_id}", headers=auth_headers)
    assert reloaded.json()["status"] == "submitted"
    assert reloaded.json()["answers"]["task2"].startswith("Final task two")


def test_listening_autosave_persists_and_reload_returns_draft(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    test = _create_published_listening(api_client, auth_headers, "autosave-listening-001")
    started = api_client.post(f"/tests/{test['id']}/attempts", headers=auth_headers)
    assert started.status_code == 201
    attempt_id = started.json()["id"]
    assert started.json()["skill"] == "listening"
    assert started.json()["status"] == "in_progress"
    assert started.json()["answers"] == {}
    assert "answer_key" not in str(started.json()["test"]["payload"])

    saved = api_client.patch(
        f"/attempts/{attempt_id}",
        json={"answers": {"1": "Taylor", "2": "B"}},
        headers=auth_headers,
    )
    assert saved.status_code == 200
    assert saved.json()["answers"] == {"1": "Taylor", "2": "B"}

    reloaded = api_client.get(f"/attempts/{attempt_id}", headers=auth_headers)
    assert reloaded.status_code == 200
    assert reloaded.json()["answers"] == {"1": "Taylor", "2": "B"}
    assert reloaded.json()["status"] == "in_progress"


def test_listening_submit_grades_out_of_forty_and_locks_attempt(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    document = listening_document(slug="grade-listening-40", question_count=40)
    created = api_client.post(
        "/tests",
        json={"document": document, "status": "published"},
        headers=auth_headers,
    )
    assert created.status_code == 201
    started = api_client.post(f"/tests/{created.json()['id']}/attempts", headers=auth_headers)
    attempt_id = started.json()["id"]
    answers = listening_answer_key(document)
    answers["1"] = "  b "
    for number in range(31, 41):
        answers.pop(str(number), None)

    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={"answers": answers},
        headers=auth_headers,
    )
    assert submitted.status_code == 200
    body = submitted.json()
    assert body["status"] == "reviewed"
    assert body["raw_score"] == 30
    assert body["band_score"] == 7.0
    assert body["submitted_at"] is not None

    locked = api_client.patch(
        f"/attempts/{attempt_id}",
        json={"answers": {"1": "A"}},
        headers=auth_headers,
    )
    assert locked.status_code == 409


def test_speaking_attempts_remain_unsupported(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    payload = deepcopy(load_fixture("speaking_valid.json"))
    payload["meta"]["id"] = "speaking-attempt-blocked"
    recording = payload["speaking"].get("recording")
    if isinstance(recording, dict):
        recording.pop("storage_key", None)
    created = api_client.post(
        "/tests",
        json={"document": payload, "status": "published"},
        headers=auth_headers,
    )
    assert created.status_code == 201
    response = api_client.post(
        f"/tests/{created.json()['id']}/attempts",
        headers=auth_headers,
    )
    assert response.status_code == 400
