from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from helpers import reading_answer_key, reading_document, writing_document

pytestmark = pytest.mark.db

READING_REVIEW = {
    "raw_score": 32,
    "band_score": 7.0,
    "summary": "Strong detail questions, weaker matching.",
    "feedback": {
        "mistakes": [
            {
                "question_number": 2,
                "given": "ii",
                "expected": "iii",
                "reason": "The heading describes the wrong paragraph focus.",
                "question_type": "matching_headings",
            }
        ]
    },
    "weakness_links": [
        {
            "book": "Reading Skills Practice",
            "unit": "Unit 3",
            "question_type": "matching_headings",
            "note": "Review heading choice before the next test.",
        }
    ],
}

WRITING_REVIEW = {
    "band_score": 6.5,
    "summary": "Clear position with uneven cohesion.",
    "feedback": {
        "mistakes": [],
        "writing": {
            "task1": {
                "band": 6.0,
                "task_achievement": {
                    "band": 6.0,
                    "comment": "The overview is present but some figures are missing.",
                },
                "coherence_and_cohesion": {
                    "band": 6.0,
                    "comment": "Paragraphing is adequate.",
                },
                "lexical_resource": {
                    "band": 6.5,
                    "comment": "Some topic vocabulary is used accurately.",
                },
                "grammatical_range_and_accuracy": {
                    "band": 6.0,
                    "comment": "Simple sentences are mostly accurate.",
                },
            },
            "task2": {
                "band": 7.0,
                "task_response": {
                    "band": 7.0,
                    "comment": "The position is clear throughout.",
                },
                "coherence_and_cohesion": {
                    "band": 6.5,
                    "comment": "Ideas are sequenced logically.",
                },
                "lexical_resource": {
                    "band": 7.0,
                    "comment": "A range of vocabulary is used with some flexibility.",
                },
                "grammatical_range_and_accuracy": {
                    "band": 6.5,
                    "comment": "Complex sentences are attempted.",
                },
            },
        },
    },
    "weakness_links": [
        {
            "book": "Writing Task Practice",
            "unit": "Unit 4",
            "question_type": "writing_task_1",
            "note": "Practise overviews for bar charts.",
        }
    ],
}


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


def _submit_reading(
    api_client: TestClient,
    auth_headers: dict[str, str],
    slug: str,
) -> str:
    document = reading_document(slug=slug)
    created = api_client.post(
        "/tests",
        json={"document": document, "status": "published"},
        headers=auth_headers,
    )
    started = api_client.post(f"/tests/{created.json()['id']}/attempts", headers=auth_headers)
    attempt_id = started.json()["id"]
    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={"answers": reading_answer_key(document)},
        headers=auth_headers,
    )
    assert submitted.status_code == 200
    return attempt_id


def _submit_writing(
    api_client: TestClient,
    auth_headers: dict[str, str],
    slug: str,
) -> str:
    test = _create_published_writing(api_client, auth_headers, slug)
    started = api_client.post(f"/tests/{test['id']}/attempts", headers=auth_headers)
    attempt_id = started.json()["id"]
    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={
            "answers": {
                "task1": "Synthetic task one essay about library visits.",
                "task2": "Synthetic task two essay about studying alone.",
            }
        },
        headers=auth_headers,
    )
    assert submitted.status_code == 200
    assert submitted.json()["status"] == "submitted"
    return attempt_id


def test_review_routes_require_jwt(api_client: TestClient) -> None:
    fake_id = "00000000-0000-0000-0000-000000000001"
    assert api_client.get("/reviews").status_code == 401
    assert api_client.get(f"/reviews/{fake_id}").status_code == 401
    assert api_client.get(f"/attempts/{fake_id}/review").status_code == 401
    assert api_client.post(f"/attempts/{fake_id}/review", json=WRITING_REVIEW).status_code == 401
    assert api_client.put(f"/attempts/{fake_id}/review", json=WRITING_REVIEW).status_code == 401
    assert api_client.get("/weakness-links").status_code == 401
    assert api_client.get(f"/reviews/{fake_id}/weakness-links").status_code == 401
    assert (
        api_client.post(
            f"/reviews/{fake_id}/weakness-links",
            json={"book": "Reading Skills Practice", "unit": "Unit 1"},
        ).status_code
        == 401
    )


def test_cannot_review_in_progress_attempt(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    test = _create_published_writing(api_client, auth_headers, "review-in-progress-writing")
    started = api_client.post(f"/tests/{test['id']}/attempts", headers=auth_headers)
    response = api_client.post(
        f"/attempts/{started.json()['id']}/review",
        json=WRITING_REVIEW,
        headers=auth_headers,
    )
    assert response.status_code == 409


def test_bot_write_creates_writing_review_and_marks_attempt_reviewed(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    attempt_id = _submit_writing(api_client, auth_headers, "review-writing-create")
    created = api_client.post(
        f"/attempts/{attempt_id}/review",
        json=WRITING_REVIEW,
        headers=auth_headers,
    )
    assert created.status_code == 201
    body = created.json()
    assert body["attempt_id"] == attempt_id
    assert body["skill"] == "writing"
    assert body["band_score"] == 6.5
    assert body["summary"] == WRITING_REVIEW["summary"]
    assert body["feedback"]["writing"]["task1"]["task_achievement"]["comment"].startswith(
        "The overview"
    )
    assert body["feedback"]["writing"]["task2"]["task_response"]["band"] == 7.0
    assert len(body["weakness_links"]) == 1
    assert body["weakness_links"][0]["book"] == "Writing Task Practice"
    assert body["weakness_links"][0]["unit"] == "Unit 4"

    attempt = api_client.get(f"/attempts/{attempt_id}", headers=auth_headers)
    assert attempt.json()["status"] == "reviewed"
    assert attempt.json()["reviewed_at"] is not None
    assert attempt.json()["band_score"] == 6.5

    fetched = api_client.get(f"/attempts/{attempt_id}/review", headers=auth_headers)
    assert fetched.status_code == 200
    assert fetched.json()["id"] == body["id"]
    assert fetched.json()["weakness_links"][0]["unit"] == "Unit 4"

    by_id = api_client.get(f"/reviews/{body['id']}", headers=auth_headers)
    assert by_id.status_code == 200
    assert by_id.json()["attempt_id"] == attempt_id


def test_duplicate_review_create_is_rejected(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    attempt_id = _submit_writing(api_client, auth_headers, "review-writing-duplicate")
    first = api_client.post(
        f"/attempts/{attempt_id}/review",
        json=WRITING_REVIEW,
        headers=auth_headers,
    )
    assert first.status_code == 201
    second = api_client.post(
        f"/attempts/{attempt_id}/review",
        json=WRITING_REVIEW,
        headers=auth_headers,
    )
    assert second.status_code == 409


def test_put_review_upserts_and_replaces_weakness_links(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    attempt_id = _submit_writing(api_client, auth_headers, "review-writing-upsert")
    created = api_client.put(
        f"/attempts/{attempt_id}/review",
        json=WRITING_REVIEW,
        headers=auth_headers,
    )
    assert created.status_code == 200
    review_id = created.json()["id"]

    updated_payload = {
        **WRITING_REVIEW,
        "band_score": 7.0,
        "summary": "Updated after a second pass.",
        "weakness_links": [
            {
                "book": "Writing Task Practice",
                "unit": "Unit 6",
                "note": "Practise topic sentences.",
            }
        ],
    }
    updated = api_client.put(
        f"/attempts/{attempt_id}/review",
        json=updated_payload,
        headers=auth_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["id"] == review_id
    assert updated.json()["band_score"] == 7.0
    assert updated.json()["summary"] == "Updated after a second pass."
    assert [link["unit"] for link in updated.json()["weakness_links"]] == ["Unit 6"]


def test_reading_review_can_be_saved_after_auto_grade(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    attempt_id = _submit_reading(api_client, auth_headers, "review-reading-after-grade")
    missing = api_client.get(f"/attempts/{attempt_id}/review", headers=auth_headers)
    assert missing.status_code == 404

    created = api_client.post(
        f"/attempts/{attempt_id}/review",
        json=READING_REVIEW,
        headers=auth_headers,
    )
    assert created.status_code == 201
    body = created.json()
    assert body["skill"] == "reading"
    assert body["raw_score"] == 32
    assert body["feedback"]["mistakes"][0]["reason"].startswith("The heading")
    assert body["weakness_links"][0]["book"] == "Reading Skills Practice"

    listed = api_client.get("/reviews?skill=reading", headers=auth_headers)
    assert listed.status_code == 200
    assert any(item["id"] == body["id"] for item in listed.json()["items"])


def test_weakness_links_can_be_written_and_read_separately(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    attempt_id = _submit_writing(api_client, auth_headers, "review-writing-links")
    created = api_client.post(
        f"/attempts/{attempt_id}/review",
        json={**WRITING_REVIEW, "weakness_links": []},
        headers=auth_headers,
    )
    review_id = created.json()["id"]
    added = api_client.post(
        f"/reviews/{review_id}/weakness-links",
        json={
            "book": "Writing Task Practice",
            "unit": "Unit 2",
            "question_type": "writing_task_2",
            "note": "Practise essay planning.",
        },
        headers=auth_headers,
    )
    assert added.status_code == 201
    assert added.json()["review_id"] == review_id
    assert added.json()["attempt_id"] == attempt_id
    assert added.json()["skill"] == "writing"

    nested = api_client.get(f"/reviews/{review_id}/weakness-links", headers=auth_headers)
    assert nested.status_code == 200
    assert nested.json()["items"][0]["unit"] == "Unit 2"

    filtered = api_client.get(
        f"/weakness-links?attempt_id={attempt_id}&skill=writing",
        headers=auth_headers,
    )
    assert filtered.status_code == 200
    assert filtered.json()["items"][0]["book"] == "Writing Task Practice"


def test_review_rejects_invalid_band_and_empty_book(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    attempt_id = _submit_writing(api_client, auth_headers, "review-writing-invalid")
    bad_band = api_client.post(
        f"/attempts/{attempt_id}/review",
        json={**WRITING_REVIEW, "band_score": 9.5},
        headers=auth_headers,
    )
    assert bad_band.status_code == 422

    created = api_client.post(
        f"/attempts/{attempt_id}/review",
        json={**WRITING_REVIEW, "weakness_links": []},
        headers=auth_headers,
    )
    empty_book = api_client.post(
        f"/reviews/{created.json()['id']}/weakness-links",
        json={"book": "", "unit": "Unit 1"},
        headers=auth_headers,
    )
    assert empty_book.status_code == 422


def test_missing_review_and_attempt_return_404(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    fake_id = "00000000-0000-0000-0000-000000000099"
    assert api_client.get(f"/attempts/{fake_id}/review", headers=auth_headers).status_code == 404
    assert api_client.get(f"/reviews/{fake_id}", headers=auth_headers).status_code == 404
    assert (
        api_client.post(
            f"/attempts/{fake_id}/review",
            json=WRITING_REVIEW,
            headers=auth_headers,
        ).status_code
        == 404
    )
