from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from helpers import reading_document, strip_keys_present, writing_document

pytestmark = pytest.mark.db


def test_test_routes_require_jwt(api_client: TestClient) -> None:
    assert api_client.get("/tests").status_code == 401
    assert api_client.post("/tests", json={"document": reading_document()}).status_code == 401
    assert api_client.get("/tests/00000000-0000-0000-0000-000000000001").status_code == 401


def test_create_and_list_published_tests_only(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    draft = api_client.post(
        "/tests",
        json={"document": reading_document(slug="draft-reading-001"), "status": "draft"},
        headers=auth_headers,
    )
    published = api_client.post(
        "/tests",
        json={"document": writing_document(slug="published-writing-001"), "status": "published"},
        headers=auth_headers,
    )
    assert draft.status_code == 201
    assert published.status_code == 201
    assert draft.json()["status"] == "draft"
    assert published.json()["status"] == "published"

    listed = api_client.get("/tests", headers=auth_headers)
    assert listed.status_code == 200
    slugs = {item["slug"] for item in listed.json()["items"]}
    assert "published-writing-001" in slugs
    assert "draft-reading-001" not in slugs

    all_tests = api_client.get("/tests", params={"status": "all"}, headers=auth_headers)
    all_slugs = {item["slug"] for item in all_tests.json()["items"]}
    assert {"draft-reading-001", "published-writing-001"} <= all_slugs


def test_get_published_test_hides_answer_keys(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    created = api_client.post(
        "/tests",
        json={"document": reading_document(slug="published-reading-keys"), "status": "published"},
        headers=auth_headers,
    )
    test_id = created.json()["id"]

    learner_view = api_client.get(f"/tests/{test_id}", headers=auth_headers)
    assert learner_view.status_code == 200
    assert strip_keys_present(learner_view.json()["payload"]) is False

    admin_view = api_client.get(
        f"/tests/{test_id}",
        params={"include_keys": True},
        headers=auth_headers,
    )
    assert strip_keys_present(admin_view.json()["payload"]) is True


def test_update_publish_and_delete_draft(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    created = api_client.post(
        "/tests",
        json={"document": reading_document(slug="crud-reading-001")},
        headers=auth_headers,
    )
    test_id = created.json()["id"]
    updated_document = reading_document(slug="crud-reading-001")
    updated_document["meta"]["title"] = "Updated synthetic reading"

    updated = api_client.put(
        f"/tests/{test_id}",
        json={"document": updated_document, "status": "draft"},
        headers=auth_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Updated synthetic reading"

    published = api_client.patch(
        f"/tests/{test_id}",
        json={"status": "published"},
        headers=auth_headers,
    )
    assert published.status_code == 200
    assert published.json()["status"] == "published"
    assert published.json()["published_at"] is not None

    deleted = api_client.delete(f"/tests/{test_id}", headers=auth_headers)
    assert deleted.status_code == 204
    missing = api_client.get(f"/tests/{test_id}", headers=auth_headers)
    assert missing.status_code == 404


def test_invalid_test_payload_is_rejected(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    payload = reading_document(slug="invalid-reading-001")
    payload["reading"]["passages"] = payload["reading"]["passages"][:1]
    response = api_client.post("/tests", json={"document": payload}, headers=auth_headers)
    assert response.status_code == 422


def test_duplicate_slug_conflicts(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    body = {"document": reading_document(slug="duplicate-reading-001")}
    first = api_client.post("/tests", json=body, headers=auth_headers)
    second = api_client.post("/tests", json=body, headers=auth_headers)
    assert first.status_code == 201
    assert second.status_code == 409
