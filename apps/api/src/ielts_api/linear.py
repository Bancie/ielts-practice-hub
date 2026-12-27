from __future__ import annotations

import os
from typing import Any, Protocol

import requests

LINEAR_API_URL = "https://api.linear.app/graphql"
REQUEST_TIMEOUT_SEC = 15


class LinearIssueClient(Protocol):
    def find_issue(self, *, title: str, project_id: str) -> dict[str, str] | None: ...

    def create_issue(
        self,
        *,
        title: str,
        description: str,
        project_id: str,
        team_id: str,
    ) -> dict[str, str]: ...

    def get_issue(self, issue_id: str) -> dict[str, str] | None: ...


class LinearApiError(RuntimeError):
    """Raised when the Linear GraphQL API returns an unexpected error."""


def get_linear_api_key() -> str:
    return os.environ.get("LINEAR_API_KEY", "").strip()


def get_linear_project_id() -> str:
    return os.environ.get("LINEAR_PROJECT_ID", "").strip()


def get_linear_team_id() -> str:
    return os.environ.get("LINEAR_TEAM_ID", "").strip()


def linear_is_configured() -> bool:
    return bool(get_linear_api_key() and get_linear_project_id())


def _authorization_header(api_key: str) -> str:
    if api_key.lower().startswith("bearer "):
        return api_key
    return api_key


class LinearGraphQLClient:
    def __init__(
        self,
        *,
        api_key: str,
        project_id: str,
        team_id: str = "",
        session: requests.Session | None = None,
    ) -> None:
        self._api_key = api_key
        self.project_id = project_id
        self.team_id = team_id
        self._session = session or requests.Session()

    def __repr__(self) -> str:
        return f"LinearGraphQLClient(project_id={self.project_id})"

    @classmethod
    def from_env(cls) -> LinearGraphQLClient | None:
        api_key = get_linear_api_key()
        project_id = get_linear_project_id()
        if not api_key or not project_id:
            return None
        return cls(api_key=api_key, project_id=project_id, team_id=get_linear_team_id())

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": _authorization_header(self._api_key),
            "Content-Type": "application/json",
        }

    def _graphql(self, query: str, variables: dict[str, Any] | None = None) -> dict[str, Any]:
        response = self._session.post(
            LINEAR_API_URL,
            json={"query": query, "variables": variables or {}},
            headers=self._headers(),
            timeout=REQUEST_TIMEOUT_SEC,
        )
        if response.status_code >= 400:
            raise LinearApiError(f"Linear request failed with HTTP {response.status_code}")
        payload = response.json()
        errors = payload.get("errors")
        if errors:
            raise LinearApiError("Linear GraphQL request returned errors")
        data = payload.get("data")
        if not isinstance(data, dict):
            raise LinearApiError("Linear GraphQL response did not include data")
        return data

    def resolve_team_id(self) -> str:
        if self.team_id:
            return self.team_id
        data = self._graphql(
            """
            query ProjectTeam($id: String!) {
              project(id: $id) {
                teams {
                  nodes { id }
                }
              }
            }
            """,
            {"id": self.project_id},
        )
        project = data.get("project") or {}
        teams = ((project.get("teams") or {}).get("nodes")) or []
        if not teams or not teams[0].get("id"):
            raise LinearApiError("Linear project has no team")
        self.team_id = str(teams[0]["id"])
        return self.team_id

    def find_issue(self, *, title: str, project_id: str) -> dict[str, str] | None:
        data = self._graphql(
            """
            query FindIssue($projectId: ID!, $title: String!) {
              issues(
                filter: {
                  project: { id: { eq: $projectId } }
                  title: { eq: $title }
                }
                first: 1
              ) {
                nodes { id identifier url title }
              }
            }
            """,
            {"projectId": project_id, "title": title},
        )
        nodes = ((data.get("issues") or {}).get("nodes")) or []
        if not nodes:
            return None
        return _issue_dict(nodes[0])

    def create_issue(
        self,
        *,
        title: str,
        description: str,
        project_id: str,
        team_id: str,
    ) -> dict[str, str]:
        data = self._graphql(
            """
            mutation IssueCreate($input: IssueCreateInput!) {
              issueCreate(input: $input) {
                success
                issue { id identifier url title }
              }
            }
            """,
            {
                "input": {
                    "title": title,
                    "description": description,
                    "projectId": project_id,
                    "teamId": team_id,
                }
            },
        )
        created = data.get("issueCreate") or {}
        issue = created.get("issue")
        if not created.get("success") or not isinstance(issue, dict):
            raise LinearApiError("Linear issueCreate did not return an issue")
        parsed = _issue_dict(issue)
        if parsed is None:
            raise LinearApiError("Linear issueCreate returned an incomplete issue")
        return parsed

    def get_issue(self, issue_id: str) -> dict[str, str] | None:
        data = self._graphql(
            """
            query Issue($id: String!) {
              issue(id: $id) { id identifier url title }
            }
            """,
            {"id": issue_id},
        )
        issue = data.get("issue")
        if not isinstance(issue, dict):
            return None
        return _issue_dict(issue)


def _issue_dict(payload: dict[str, Any]) -> dict[str, str] | None:
    issue_id = payload.get("id")
    if not issue_id:
        return None
    identifier = payload.get("identifier") or ""
    url = payload.get("url") or ""
    title = payload.get("title") or ""
    return {
        "id": str(issue_id),
        "identifier": str(identifier),
        "url": str(url),
        "title": str(title),
    }


def get_optional_linear_client() -> LinearGraphQLClient | None:
    return LinearGraphQLClient.from_env()
