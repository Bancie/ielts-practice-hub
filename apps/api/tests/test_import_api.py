from __future__ import annotations

from copy import deepcopy

import pytest
from fastapi.testclient import TestClient

from conftest import load_fixture
from helpers import listening_document, reading_document, speaking_document, writing_document

pytestmark = pytest.mark.db


def _error_fields(response_json: dict) -> list[str]:
    return [item["field"] for item in response_json["errors"]]


def test_import_routes_require_jwt(api_client: TestClient) -> None:
    assert api_client.post("/tests/import", json=reading_document()).status_code == 401
    assert (
        api_client.post("/tests/00000000-0000-0000-0000-000000000001/publish").status_code == 401
    )


def test_valid_json_imports_as_draft(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = api_client.post(
        "/tests/import",
        json=reading_document(slug="import-reading-001"),
        headers=auth_headers,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "draft"
    assert body["slug"] == "import-reading-001"
    assert body["published_at"] is None
    assert body["payload"]["meta"]["title"] == "Synthetic reading sample"

    listed = api_client.get("/tests", headers=auth_headers)
    slugs = {item["slug"] for item in listed.json()["items"]}
    assert "import-reading-001" not in slugs

    drafts = api_client.get("/tests", params={"status": "draft"}, headers=auth_headers)
    draft_slugs = {item["slug"] for item in drafts.json()["items"]}
    assert "import-reading-001" in draft_slugs


def test_import_accepts_wrapped_document(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = api_client.post(
        "/tests/import",
        json={"document": writing_document(slug="import-writing-001")},
        headers=auth_headers,
    )
    assert response.status_code == 201
    assert response.json()["status"] == "draft"
    assert response.json()["skill"] == "writing"


def test_invalid_json_returns_field_level_errors(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    payload = reading_document(slug="import-invalid-reading")
    payload["reading"]["passages"] = payload["reading"]["passages"][:1]
    payload["meta"]["title"] = ""
    payload["reading"]["passages"][0]["question_groups"][0]["questions"][0]["number"] = 9
    response = api_client.post("/tests/import", json=payload, headers=auth_headers)
    assert response.status_code == 422
    body = response.json()
    assert body["ok"] is False
    fields = _error_fields(body)
    assert "meta.title" in fields
    assert "reading.passages" in fields
    assert any(field.endswith(".number") for field in fields)
    assert any(item["message"] for item in body["errors"])


def test_broken_numbering_reports_question_field(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = api_client.post(
        "/tests/import",
        json=load_fixture("reading_broken_numbering.json"),
        headers=auth_headers,
    )
    assert response.status_code == 422
    body = response.json()
    assert body["ok"] is False
    numbering = next(item for item in body["errors"] if "contiguous" in item["message"])
    assert numbering["field"].endswith(".number")
    assert "expected 2" in numbering["message"]
    assert "got 3" in numbering["message"]


def test_missing_answer_key_reports_answer_key_field(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    response = api_client.post(
        "/tests/import",
        json=load_fixture("listening_missing_answer_key.json"),
        headers=auth_headers,
    )
    assert response.status_code == 422
    fields = _error_fields(response.json())
    assert any(field.endswith(".answer_key") for field in fields)


def test_import_always_creates_draft_even_if_status_is_sent(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    payload = speaking_document(slug="import-speaking-001")
    response = api_client.post("/tests/import", json=payload, headers=auth_headers)
    assert response.status_code == 201
    assert response.json()["status"] == "draft"


def test_publish_makes_draft_available_to_learners(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    imported = api_client.post(
        "/tests/import",
        json=listening_document(slug="import-listening-publish"),
        headers=auth_headers,
    )
    test_id = imported.json()["id"]

    blocked = api_client.post(f"/tests/{test_id}/attempts", headers=auth_headers)
    assert blocked.status_code == 409

    published = api_client.post(f"/tests/{test_id}/publish", headers=auth_headers)
    assert published.status_code == 200
    assert published.json()["status"] == "published"
    assert published.json()["published_at"] is not None

    listed = api_client.get("/tests", params={"skill": "listening"}, headers=auth_headers)
    slugs = {item["slug"] for item in listed.json()["items"]}
    assert "import-listening-publish" in slugs

    started = api_client.post(f"/tests/{test_id}/attempts", headers=auth_headers)
    assert started.status_code == 201


def test_duplicate_import_slug_conflicts(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    body = reading_document(slug="import-duplicate-reading")
    first = api_client.post("/tests/import", json=body, headers=auth_headers)
    second = api_client.post("/tests/import", json=deepcopy(body), headers=auth_headers)
    assert first.status_code == 201
    assert second.status_code == 409
