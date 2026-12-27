from __future__ import annotations

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from helpers import reading_answer_key, reading_document, writing_document
from ielts_api.db.enums import SyncEntityType
from ielts_api.db.models import RecurringWeakness, SyncRef
from ielts_api.linear import get_optional_linear_client
from ielts_api.main import app
from ielts_api.weaknesses import RECURRING_ATTEMPT_THRESHOLD

pytestmark = pytest.mark.db


class FakeLinearClient:
    def __init__(self) -> None:
        self.created: list[dict[str, Any]] = []
        self.issues_by_title: dict[str, dict[str, str]] = {}
        self._next = 1

    def find_issue(self, *, title: str, project_id: str) -> dict[str, str] | None:
        return self.issues_by_title.get(title)

    def create_issue(
        self,
        *,
        title: str,
        description: str,
        project_id: str,
        team_id: str,
    ) -> dict[str, str]:
        issue_id = f"issue-{self._next}"
        identifier = f"PER-{9200 + self._next}"
        self._next += 1
        issue = {
            "id": issue_id,
            "identifier": identifier,
            "url": f"https://linear.app/bancie/issue/{identifier}",
            "title": title,
        }
        self.created.append(
            {
                "title": title,
                "description": description,
                "project_id": project_id,
                "team_id": team_id,
                **issue,
            }
        )
        self.issues_by_title[title] = issue
        return issue

    def get_issue(self, issue_id: str) -> dict[str, str] | None:
        for issue in self.issues_by_title.values():
            if issue["id"] == issue_id or issue["identifier"] == issue_id:
                return issue
        return None


@pytest.fixture
def linear_client() -> FakeLinearClient:
    fake = FakeLinearClient()
    app.dependency_overrides[get_optional_linear_client] = lambda: fake
    try:
        yield fake
    finally:
        app.dependency_overrides.pop(get_optional_linear_client, None)


def _reading_review(question_type: str = "matching_headings") -> dict[str, Any]:
    return {
        "raw_score": 32,
        "band_score": 7.0,
        "summary": "Matching headings still slip.",
        "feedback": {
            "mistakes": [
                {
                    "question_number": 2,
                    "given": "ii",
                    "expected": "iii",
                    "reason": "The heading describes the wrong paragraph focus.",
                    "question_type": question_type,
                }
            ]
        },
        "weakness_links": [
            {
                "book": "Reading Skills Practice",
                "unit": "Unit 3",
                "question_type": question_type,
                "note": "Review heading choice before the next test.",
            }
        ],
    }


def _submit_and_review_reading(
    api_client: TestClient,
    auth_headers: dict[str, str],
    slug: str,
    *,
    question_type: str = "matching_headings",
    wrong_heading: bool = False,
) -> str:
    document = reading_document(slug=slug)
    created = api_client.post(
        "/tests",
        json={"document": document, "status": "published"},
        headers=auth_headers,
    )
    started = api_client.post(f"/tests/{created.json()['id']}/attempts", headers=auth_headers)
    attempt_id = started.json()["id"]
    answers = reading_answer_key(document)
    if wrong_heading:
        answers["2"] = "ii"
    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={"answers": answers},
        headers=auth_headers,
    )
    assert submitted.status_code == 200
    reviewed = api_client.post(
        f"/attempts/{attempt_id}/review",
        json=_reading_review(question_type),
        headers=auth_headers,
    )
    assert reviewed.status_code == 201
    return attempt_id


def _submit_and_review_writing(
    api_client: TestClient,
    auth_headers: dict[str, str],
    slug: str,
) -> str:
    created = api_client.post(
        "/tests",
        json={"document": writing_document(slug=slug), "status": "published"},
        headers=auth_headers,
    )
    started = api_client.post(f"/tests/{created.json()['id']}/attempts", headers=auth_headers)
    attempt_id = started.json()["id"]
    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={"answers": {"task1": "Synthetic task one.", "task2": "Synthetic task two."}},
        headers=auth_headers,
    )
    assert submitted.status_code == 200
    reviewed = api_client.post(
        f"/attempts/{attempt_id}/review",
        json={
            "band_score": 6.5,
            "summary": "Overview is thin.",
            "feedback": {"mistakes": []},
            "weakness_links": [
                {
                    "book": "Writing Task Practice",
                    "unit": "Unit 4",
                    "question_type": "writing_task_1",
                    "note": "Practise overviews.",
                }
            ],
        },
        headers=auth_headers,
    )
    assert reviewed.status_code == 201
    return attempt_id


def test_progress_routes_require_jwt(api_client: TestClient) -> None:
    assert api_client.get("/progress").status_code == 401
    assert api_client.post("/progress/sync-linear").status_code == 401
    assert api_client.get("/weaknesses/recurring").status_code == 401


def test_progress_documents_threshold_and_ignores_one_off_mistakes(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    _submit_and_review_reading(api_client, auth_headers, "progress-one-off")
    response = api_client.get("/progress", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["recurring_attempt_threshold"] == RECURRING_ATTEMPT_THRESHOLD
    assert body["recurring_weaknesses"] == []


def test_progress_detects_recurring_weakness_across_attempts(
    api_client: TestClient,
    auth_headers: dict[str, str],
    db_session: Session,
) -> None:
    first = _submit_and_review_reading(api_client, auth_headers, "progress-reading-a")
    second = _submit_and_review_reading(api_client, auth_headers, "progress-reading-b")
    response = api_client.get("/weaknesses/recurring", headers=auth_headers)
    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) == 1
    weakness = items[0]
    assert weakness["skill"] == "reading"
    assert weakness["question_type"] == "matching_headings"
    assert weakness["attempt_count"] == 2
    assert weakness["latest_attempt_id"] == second
    assert weakness["book"] == "Reading Skills Practice"
    assert weakness["unit"] == "Unit 3"
    assert first != second

    stored = list(db_session.scalars(select(RecurringWeakness)))
    assert len(stored) == 1
    assert stored[0].attempt_count == 2


def test_progress_returns_skill_and_question_type_trends(
    api_client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    _submit_and_review_reading(
        api_client,
        auth_headers,
        "progress-trend-a",
        wrong_heading=True,
    )
    _submit_and_review_writing(api_client, auth_headers, "progress-trend-writing")
    response = api_client.get("/progress", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()

    reading = next(item for item in body["skills"] if item["skill"] == "reading")
    writing = next(item for item in body["skills"] if item["skill"] == "writing")
    assert len(reading["points"]) == 1
    assert reading["points"][0]["band_score"] is not None
    assert reading["points"][0]["accuracy"] is not None
    assert writing["points"][0]["band_score"] == 6.5

    matching = next(
        item
        for item in body["question_types"]
        if item["skill"] == "reading" and item["question_type"] == "matching_headings"
    )
    assert matching["points"][0]["accuracy"] == 0
    writing_type = next(
        item
        for item in body["question_types"]
        if item["skill"] == "writing" and item["question_type"] == "writing_task_1"
    )
    assert writing_type["points"][0]["mistake_count"] >= 1


def test_linear_sync_creates_one_issue_for_recurring_weakness_only(
    api_client: TestClient,
    auth_headers: dict[str, str],
    linear_client: FakeLinearClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LINEAR_PROJECT_ID", "project-ielts")
    monkeypatch.setenv("LINEAR_TEAM_ID", "team-personal")
    first = _submit_and_review_reading(api_client, auth_headers, "linear-once")
    skipped = api_client.post("/progress/sync-linear", headers=auth_headers)
    assert skipped.status_code == 200
    assert skipped.json()["created"] == 0
    assert linear_client.created == []

    second = _submit_and_review_reading(api_client, auth_headers, "linear-twice")
    synced = api_client.post("/progress/sync-linear", headers=auth_headers)
    assert synced.status_code == 200
    body = synced.json()
    assert body["created"] == 1
    assert body["linked"] == 0
    assert len(linear_client.created) == 1
    created = linear_client.created[0]
    assert created["title"] == "IELTS weakness: reading / matching_headings"
    assert created["project_id"] == "project-ielts"
    assert f"/attempts/{second}/results" in created["description"]
    assert first not in created["title"]

    again = api_client.post("/progress/sync-linear", headers=auth_headers)
    assert again.status_code == 200
    assert again.json()["created"] == 0
    assert again.json()["linked"] == 1
    assert len(linear_client.created) == 1

    refs = list(
        db_session.scalars(
            select(SyncRef).where(SyncRef.entity_type == SyncEntityType.RECURRING_WEAKNESS)
        )
    )
    assert len(refs) == 1
    assert refs[0].linear_issue_id == created["id"]

    progress = api_client.get("/progress", headers=auth_headers).json()
    weakness = progress["recurring_weaknesses"][0]
    assert weakness["linear_issue_id"] == created["id"]
    assert weakness["linear_issue_url"] == created["url"]


def test_linear_sync_reuses_existing_issue_found_by_title(
    api_client: TestClient,
    auth_headers: dict[str, str],
    linear_client: FakeLinearClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LINEAR_PROJECT_ID", "project-ielts")
    monkeypatch.setenv("LINEAR_TEAM_ID", "team-personal")
    linear_client.issues_by_title["IELTS weakness: reading / matching_headings"] = {
        "id": "existing-issue",
        "identifier": "PER-9300",
        "url": "https://linear.app/bancie/issue/PER-9300",
        "title": "IELTS weakness: reading / matching_headings",
    }
    _submit_and_review_reading(api_client, auth_headers, "linear-existing-a")
    _submit_and_review_reading(api_client, auth_headers, "linear-existing-b")
    response = api_client.post("/progress/sync-linear", headers=auth_headers)
    assert response.status_code == 200
    assert response.json()["created"] == 0
    assert response.json()["linked"] == 1
    assert linear_client.created == []
    progress = api_client.get("/progress", headers=auth_headers).json()
    assert progress["recurring_weaknesses"][0]["linear_issue_id"] == "existing-issue"


def test_linear_sync_is_noop_when_unconfigured(
    api_client: TestClient,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("LINEAR_API_KEY", raising=False)
    monkeypatch.delenv("LINEAR_PROJECT_ID", raising=False)
    app.dependency_overrides.pop(get_optional_linear_client, None)
    _submit_and_review_reading(api_client, auth_headers, "linear-off-a")
    _submit_and_review_reading(api_client, auth_headers, "linear-off-b")
    response = api_client.post("/progress/sync-linear", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["configured"] is False
    assert body["created"] == 0
    progress = api_client.get("/progress", headers=auth_headers).json()
    assert progress["linear_configured"] is False
    assert len(progress["recurring_weaknesses"]) == 1
    assert progress["recurring_weaknesses"][0]["linear_issue_id"] is None
