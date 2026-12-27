from __future__ import annotations

import logging
import os
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ielts_api.auth import get_cors_origins
from ielts_api.db.enums import SyncEntityType
from ielts_api.db.models import RecurringWeakness, SyncRef
from ielts_api.linear import LinearApiError, LinearIssueClient, get_linear_project_id
from ielts_api.progress import list_current_recurring_weaknesses
from ielts_api.weaknesses import RECURRING_ATTEMPT_THRESHOLD

logger = logging.getLogger(__name__)


def weakness_issue_title(skill: str, question_type: str) -> str:
    return f"IELTS weakness: {skill} / {question_type}"


def get_web_app_url() -> str:
    configured = os.environ.get("WEB_APP_URL", "").strip().rstrip("/")
    if configured:
        return configured
    origins = get_cors_origins()
    if origins:
        return origins[0].rstrip("/")
    return "http://127.0.0.1:5173"


def weakness_issue_description(weakness: RecurringWeakness) -> str:
    review_path = (
        f"/attempts/{weakness.latest_attempt_id}/results" if weakness.latest_attempt_id else ""
    )
    review_url = f"{get_web_app_url()}{review_path}" if review_path else "Review link unavailable"
    lines = [
        (
            "Recurring IELTS weakness detected after the same skill and question type "
            f"appeared in at least {RECURRING_ATTEMPT_THRESHOLD} reviewed attempts."
        ),
        "",
        f"- Skill: {weakness.skill.value}",
        f"- Question type: {weakness.question_type}",
        f"- Attempts: {weakness.attempt_count}",
        f"- Latest review: {review_url}",
    ]
    if weakness.book and weakness.unit:
        lines.append(f"- Recommended review: {weakness.book}, {weakness.unit}")
    if weakness.note:
        lines.append(f"- Note: {weakness.note}")
    lines.extend(
        [
            "",
            f"Fingerprint: ielts-weakness:{weakness.skill.value}:{weakness.question_type}",
        ]
    )
    return "\n".join(lines)


def _team_id(client: LinearIssueClient) -> str:
    resolver = getattr(client, "resolve_team_id", None)
    if callable(resolver):
        return str(resolver())
    team_id = getattr(client, "team_id", "") or os.environ.get("LINEAR_TEAM_ID", "").strip()
    if not team_id:
        raise LinearApiError("LINEAR_TEAM_ID is not set")
    return str(team_id)


def _project_id(client: LinearIssueClient) -> str:
    return str(getattr(client, "project_id", "") or get_linear_project_id())


def _get_sync_ref(session: Session, weakness_id) -> SyncRef | None:
    return session.scalar(
        select(SyncRef).where(
            SyncRef.entity_type == SyncEntityType.RECURRING_WEAKNESS,
            SyncRef.entity_id == weakness_id,
        )
    )


def _store_issue(session: Session, weakness: RecurringWeakness, issue: dict[str, str]) -> SyncRef:
    extra = {
        "identifier": issue.get("identifier"),
        "url": issue.get("url"),
        "title": issue.get("title"),
        "skill": weakness.skill.value,
        "question_type": weakness.question_type,
    }
    sync_ref = _get_sync_ref(session, weakness.id)
    if sync_ref is None:
        sync_ref = SyncRef(
            entity_type=SyncEntityType.RECURRING_WEAKNESS,
            entity_id=weakness.id,
            linear_issue_id=issue["id"],
            extra=extra,
        )
        session.add(sync_ref)
    else:
        sync_ref.linear_issue_id = issue["id"]
        sync_ref.extra = extra
    session.flush()
    return sync_ref


def sync_recurring_weaknesses_to_linear(
    session: Session,
    client: LinearIssueClient | None,
) -> dict[str, Any]:
    weaknesses = list_current_recurring_weaknesses(session)
    if client is None:
        return {
            "configured": False,
            "created": 0,
            "linked": 0,
            "skipped": len(weaknesses),
        }

    created = 0
    linked = 0
    skipped = 0
    project_id = _project_id(client)
    team_id = _team_id(client)
    for weakness in weaknesses:
        existing = _get_sync_ref(session, weakness.id)
        if existing is not None and existing.linear_issue_id:
            stored = client.get_issue(existing.linear_issue_id)
            if stored is not None:
                _store_issue(session, weakness, stored)
            linked += 1
            continue

        title = weakness_issue_title(weakness.skill.value, weakness.question_type)
        found = client.find_issue(title=title, project_id=project_id)
        if found is not None:
            _store_issue(session, weakness, found)
            linked += 1
            continue

        issue = client.create_issue(
            title=title,
            description=weakness_issue_description(weakness),
            project_id=project_id,
            team_id=team_id,
        )
        _store_issue(session, weakness, issue)
        created += 1

    return {
        "configured": True,
        "created": created,
        "linked": linked,
        "skipped": skipped,
    }
