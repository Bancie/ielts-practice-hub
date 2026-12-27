from __future__ import annotations

import os
from typing import Any, Protocol

import requests

IELTS_PROJECT_ID = 6241356
DEFAULT_ORGANIZATION_ID = 21870284
DEFAULT_WORKSPACE_ID = 21869648
TOGGL_API_BASE = "https://focus.toggl.com/api"
REQUEST_TIMEOUT_SEC = 15


class TogglTimerClient(Protocol):
    project_id: int

    def start_entry(self, *, description: str, project_id: int) -> str: ...

    def stop_entry(self, entry_id: str | None = None) -> str | None: ...

    def current_entry_id(self) -> str | None: ...


class TogglApiError(RuntimeError):
    """Raised when the Toggl Focus API returns an unexpected error."""


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return default
    return int(raw)


def get_toggl_api_token() -> str:
    return os.environ.get("TOGGL_API_TOKEN", "").strip()


def toggl_is_configured() -> bool:
    return bool(get_toggl_api_token())


def get_toggl_project_id() -> int:
    return _env_int("TOGGL_PROJECT_ID", IELTS_PROJECT_ID)


class TogglFocusClient:
    def __init__(
        self,
        *,
        token: str,
        organization_id: int,
        workspace_id: int,
        project_id: int,
        session: requests.Session | None = None,
    ) -> None:
        self._token = token
        self.organization_id = organization_id
        self.workspace_id = workspace_id
        self.project_id = project_id
        self._session = session or requests.Session()

    def __repr__(self) -> str:
        return (
            "TogglFocusClient("
            f"organization_id={self.organization_id}, "
            f"workspace_id={self.workspace_id}, "
            f"project_id={self.project_id})"
        )

    @classmethod
    def from_env(cls) -> TogglFocusClient | None:
        token = get_toggl_api_token()
        if not token:
            return None
        return cls(
            token=token,
            organization_id=_env_int("TOGGL_ORGANIZATION_ID", DEFAULT_ORGANIZATION_ID),
            workspace_id=_env_int("TOGGL_WORKSPACE_ID", DEFAULT_WORKSPACE_ID),
            project_id=get_toggl_project_id(),
        )

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self._token}",
            "Content-Type": "application/json",
        }

    def _tracking_url(self, action: str) -> str:
        return (
            f"{TOGGL_API_BASE}/organizations/{self.organization_id}"
            f"/workspaces/{self.workspace_id}/tracking/{action}"
        )

    def start_entry(self, *, description: str, project_id: int) -> str:
        response = self._session.post(
            self._tracking_url("start"),
            json={
                "description": description,
                "project_id": project_id,
                "type": "activity",
                "billable": False,
            },
            headers=self._headers(),
            timeout=REQUEST_TIMEOUT_SEC,
        )
        if response.status_code >= 400:
            raise TogglApiError(f"Toggl start failed with HTTP {response.status_code}")
        payload = response.json()
        entry_id = payload.get("id")
        if entry_id is None:
            raise TogglApiError("Toggl start response did not include an entry id")
        return str(entry_id)

    def current_entry_id(self) -> str | None:
        response = self._session.get(
            self._tracking_url("current"),
            headers=self._headers(),
            timeout=REQUEST_TIMEOUT_SEC,
        )
        if response.status_code == 204:
            return None
        if response.status_code >= 400:
            raise TogglApiError(f"Toggl current failed with HTTP {response.status_code}")
        payload: dict[str, Any] = response.json()
        entry_id = payload.get("id")
        return str(entry_id) if entry_id is not None else None

    def stop_entry(self, entry_id: str | None = None) -> str | None:
        current = self.current_entry_id()
        if current is None:
            return None
        if entry_id is not None and current != entry_id:
            return None
        response = self._session.post(
            self._tracking_url("stop"),
            json={},
            headers=self._headers(),
            timeout=REQUEST_TIMEOUT_SEC,
        )
        if response.status_code == 400:
            return None
        if response.status_code >= 400:
            raise TogglApiError(f"Toggl stop failed with HTTP {response.status_code}")
        return current


def get_optional_toggl_client() -> TogglFocusClient | None:
    return TogglFocusClient.from_env()
