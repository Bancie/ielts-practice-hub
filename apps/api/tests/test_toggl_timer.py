from __future__ import annotations

from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from helpers import (
    listening_document,
    reading_document,
    speaking_document,
    writing_document,
)
from ielts_api.db.enums import SyncEntityType
from ielts_api.db.models import SyncRef
from ielts_api.main import app
from ielts_api.toggl import IELTS_PROJECT_ID, TogglFocusClient, get_optional_toggl_client

pytestmark = pytest.mark.db

SKILL_CASES = (
    ("listening", listening_document, "L"),
    ("reading", reading_document, "R"),
    ("writing", writing_document, "W"),
    ("speaking", speaking_document, "S"),
)


class FakeTogglClient:
    def __init__(self) -> None:
        self.started: list[dict[str, Any]] = []
        self.stopped: list[str] = []
        self.current_id: str | None = None
        self._next_id = 9001

    def start_entry(self, *, description: str, project_id: int) -> str:
        entry_id = str(self._next_id)
        self._next_id += 1
        self.started.append(
            {
                "id": entry_id,
                "description": description,
                "project_id": project_id,
            }
        )
        self.current_id = entry_id
        return entry_id

    def stop_entry(self, entry_id: str | None = None) -> str | None:
        running = self.current_id
        if running is None:
            return None
        if entry_id is not None and running != entry_id:
            return None
        self.stopped.append(running)
        self.current_id = None
        return running

    def current_entry_id(self) -> str | None:
        return self.current_id


@pytest.fixture
def toggl_client() -> FakeTogglClient:
    fake = FakeTogglClient()
    app.dependency_overrides[get_optional_toggl_client] = lambda: fake
    try:
        yield fake
    finally:
        app.dependency_overrides.pop(get_optional_toggl_client, None)


def _publish_test(
    api_client: TestClient,
    auth_headers: dict[str, str],
    skill: str,
    document_factory: Any,
    slug: str,
) -> dict[str, Any]:
    document = document_factory(slug=slug)
    response = api_client.post(
        "/tests",
        json={"document": document, "status": "published"},
        headers=auth_headers,
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["skill"] == skill
    return body


def _sync_ref(session: Session, attempt_id: str) -> SyncRef | None:
    return session.scalar(
        select(SyncRef).where(
            SyncRef.entity_type == SyncEntityType.ATTEMPT,
            SyncRef.entity_id == UUID(attempt_id),
        )
    )


@pytest.mark.parametrize(("skill", "document_factory", "prefix"), SKILL_CASES)
def test_starting_attempt_creates_prefixed_toggl_entry(
    api_client: TestClient,
    auth_headers: dict[str, str],
    db_session: Session,
    toggl_client: FakeTogglClient,
    skill: str,
    document_factory: Any,
    prefix: str,
) -> None:
    test = _publish_test(
        api_client,
        auth_headers,
        skill,
        document_factory,
        f"toggl-start-{skill}",
    )
    started = api_client.post(f"/tests/{test['id']}/attempts", headers=auth_headers)
    assert started.status_code == 201, started.text
    body = started.json()
    assert body["timer_paused"] is False
    assert "TOGGL_API_TOKEN" not in str(body)
    assert "Bearer" not in str(body)
    assert len(toggl_client.started) == 1
    entry = toggl_client.started[0]
    assert entry["project_id"] == IELTS_PROJECT_ID
    assert entry["description"] == f"{prefix} {test['title']}"
    stored = _sync_ref(db_session, body["id"])
    assert stored is not None
    assert stored.toggl_entry_id == entry["id"]


def test_pause_and_submit_stop_toggl_entry(
    api_client: TestClient,
    auth_headers: dict[str, str],
    db_session: Session,
    toggl_client: FakeTogglClient,
) -> None:
    test = _publish_test(
        api_client,
        auth_headers,
        "reading",
        reading_document,
        "toggl-pause-submit",
    )
    started = api_client.post(f"/tests/{test['id']}/attempts", headers=auth_headers)
    attempt_id = started.json()["id"]
    first_entry = toggl_client.started[0]["id"]

    paused = api_client.post(f"/attempts/{attempt_id}/pause", headers=auth_headers)
    assert paused.status_code == 200, paused.text
    assert paused.json()["timer_paused"] is True
    assert paused.json()["timer_pause_started_at"] is not None
    assert paused.json()["status"] == "in_progress"
    assert toggl_client.stopped == [first_entry]
    assert toggl_client.current_id is None

    resumed = api_client.post(f"/attempts/{attempt_id}/resume", headers=auth_headers)
    assert resumed.status_code == 200, resumed.text
    assert resumed.json()["timer_paused"] is False
    assert resumed.json()["timer_pause_started_at"] is None
    assert resumed.json()["timer_paused_ms"] >= 0
    assert len(toggl_client.started) == 2
    second_entry = toggl_client.started[1]["id"]
    stored = _sync_ref(db_session, attempt_id)
    assert stored is not None
    assert stored.toggl_entry_id == second_entry

    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={"answers": {}},
        headers=auth_headers,
    )
    assert submitted.status_code == 200, submitted.text
    assert toggl_client.stopped == [first_entry, second_entry]
    assert toggl_client.current_id is None
    stored = _sync_ref(db_session, attempt_id)
    assert stored is not None
    assert stored.toggl_entry_id == second_entry


def test_submit_stops_running_timer_without_pause(
    api_client: TestClient,
    auth_headers: dict[str, str],
    toggl_client: FakeTogglClient,
) -> None:
    test = _publish_test(
        api_client,
        auth_headers,
        "writing",
        writing_document,
        "toggl-submit-running",
    )
    started = api_client.post(f"/tests/{test['id']}/attempts", headers=auth_headers)
    attempt_id = started.json()["id"]
    entry_id = toggl_client.started[0]["id"]

    submitted = api_client.post(
        f"/attempts/{attempt_id}/submit",
        json={"answers": {"task1": "Essay one.", "task2": "Essay two."}},
        headers=auth_headers,
    )
    assert submitted.status_code == 200, submitted.text
    assert toggl_client.stopped == [entry_id]


def test_timer_routes_require_jwt(api_client: TestClient) -> None:
    fake_id = "00000000-0000-0000-0000-000000000001"
    assert api_client.post(f"/attempts/{fake_id}/pause").status_code == 401
    assert api_client.post(f"/attempts/{fake_id}/resume").status_code == 401


def test_attempt_start_succeeds_when_toggl_is_not_configured(
    api_client: TestClient,
    auth_headers: dict[str, str],
    db_session: Session,
) -> None:
    app.dependency_overrides[get_optional_toggl_client] = lambda: None
    try:
        test = _publish_test(
            api_client,
            auth_headers,
            "reading",
            reading_document,
            "toggl-unconfigured",
        )
        started = api_client.post(f"/tests/{test['id']}/attempts", headers=auth_headers)
        assert started.status_code == 201
        assert started.json()["timer_paused"] is False
        assert _sync_ref(db_session, started.json()["id"]) is None

        paused = api_client.post(
            f"/attempts/{started.json()['id']}/pause",
            headers=auth_headers,
        )
        assert paused.status_code == 200
        assert paused.json()["timer_paused"] is True
    finally:
        app.dependency_overrides.pop(get_optional_toggl_client, None)


def test_toggl_client_reads_token_from_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TOGGL_API_TOKEN", "toggl_sk_test_token_not_real")
    monkeypatch.setenv("TOGGL_ORGANIZATION_ID", "21870284")
    monkeypatch.setenv("TOGGL_WORKSPACE_ID", "21869648")
    client = TogglFocusClient.from_env()
    assert client is not None
    assert client.project_id == IELTS_PROJECT_ID
    assert "toggl_sk_test_token_not_real" not in repr(client)


def test_toggl_http_client_starts_and_stops_with_bearer_token() -> None:
    calls: list[dict[str, Any]] = []

    class FakeResponse:
        def __init__(self, status_code: int, payload: dict[str, Any] | None = None) -> None:
            self.status_code = status_code
            self._payload = payload or {}

        def json(self) -> dict[str, Any]:
            return self._payload

    class FakeSession:
        def post(self, url: str, **kwargs: Any) -> FakeResponse:
            calls.append({"method": "POST", "url": url, **kwargs})
            if url.endswith("/tracking/start"):
                return FakeResponse(200, {"id": 4242})
            return FakeResponse(200, {"id": 4242, "duration": 12})

        def get(self, url: str, **kwargs: Any) -> FakeResponse:
            calls.append({"method": "GET", "url": url, **kwargs})
            return FakeResponse(200, {"id": 4242})

    client = TogglFocusClient(
        token="toggl_sk_test_token_not_real",
        organization_id=21870284,
        workspace_id=21869648,
        project_id=IELTS_PROJECT_ID,
        session=FakeSession(),  # type: ignore[arg-type]
    )
    entry_id = client.start_entry(description="R Public sample", project_id=IELTS_PROJECT_ID)
    assert entry_id == "4242"
    stopped = client.stop_entry(entry_id)
    assert stopped == "4242"
    start_call = calls[0]
    assert start_call["url"].endswith(
        "/organizations/21870284/workspaces/21869648/tracking/start"
    )
    assert start_call["json"]["project_id"] == IELTS_PROJECT_ID
    assert start_call["json"]["description"] == "R Public sample"
    assert start_call["headers"]["Authorization"] == "Bearer toggl_sk_test_token_not_real"
    assert all("toggl_sk_test_token_not_real" not in call["url"] for call in calls)
