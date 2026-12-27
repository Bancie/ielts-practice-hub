from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from ielts_api.db.enums import SyncEntityType
from ielts_api.db.models import Attempt, SyncRef, Test
from ielts_api.schema.enums import Skill
from ielts_api.toggl import TogglApiError, TogglTimerClient, get_toggl_project_id

logger = logging.getLogger(__name__)

SKILL_PREFIX: dict[Skill, str] = {
    Skill.LISTENING: "L",
    Skill.READING: "R",
    Skill.WRITING: "W",
    Skill.SPEAKING: "S",
}
LOCAL_ENTRY_ID = "local"


def timer_description(skill: Skill, title: str) -> str:
    return f"{SKILL_PREFIX[skill]} {title}".strip()


def get_attempt_sync_ref(session: Session, attempt_id: UUID) -> SyncRef | None:
    return session.scalar(
        select(SyncRef).where(
            SyncRef.entity_type == SyncEntityType.ATTEMPT,
            SyncRef.entity_id == attempt_id,
        )
    )


def is_timer_paused(session: Session, attempt_id: UUID) -> bool:
    extra = _extra_dict(get_attempt_sync_ref(session, attempt_id))
    return bool(extra.get("paused"))


def timer_pause_state(session: Session, attempt_id: UUID) -> tuple[bool, int, datetime | None]:
    extra = _extra_dict(get_attempt_sync_ref(session, attempt_id))
    paused = bool(extra.get("paused"))
    paused_total_ms = extra.get("paused_total_ms")
    total_ms = int(paused_total_ms) if isinstance(paused_total_ms, int | float) else 0
    started_raw = extra.get("pause_started_at")
    started_at = None
    if isinstance(started_raw, str) and started_raw:
        started_at = datetime.fromisoformat(started_raw)
    return paused, total_ms, started_at


def _elapsed_pause_ms(started_raw: object, now: datetime) -> int:
    if not isinstance(started_raw, str) or not started_raw:
        return 0
    started_at = datetime.fromisoformat(started_raw)
    if started_at.tzinfo is None:
        started_at = started_at.replace(tzinfo=UTC)
    return max(0, int((now - started_at).total_seconds() * 1000))


def _extra_dict(sync_ref: SyncRef | None) -> dict[str, Any]:
    if sync_ref is None or not isinstance(sync_ref.extra, dict):
        return {}
    return dict(sync_ref.extra)


def _upsert_sync_ref(
    session: Session,
    attempt_id: UUID,
    *,
    toggl_entry_id: str,
    extra: dict[str, Any],
) -> SyncRef:
    sync_ref = get_attempt_sync_ref(session, attempt_id)
    if sync_ref is None:
        sync_ref = SyncRef(
            entity_type=SyncEntityType.ATTEMPT,
            entity_id=attempt_id,
            toggl_entry_id=toggl_entry_id,
            extra=extra,
        )
        session.add(sync_ref)
    else:
        sync_ref.toggl_entry_id = toggl_entry_id
        sync_ref.extra = extra
    session.flush()
    return sync_ref


def _append_entry_id(extra: dict[str, Any], entry_id: str) -> dict[str, Any]:
    history = extra.get("entry_ids")
    entry_ids = [str(item) for item in history] if isinstance(history, list) else []
    if entry_id not in entry_ids:
        entry_ids.append(entry_id)
    extra["entry_ids"] = entry_ids
    return extra


def start_study_timer(
    session: Session,
    attempt: Attempt,
    test: Test,
    client: TogglTimerClient | None,
) -> None:
    if client is None:
        return
    description = timer_description(attempt.skill, test.title)
    project_id = getattr(client, "project_id", None) or get_toggl_project_id()
    try:
        entry_id = client.start_entry(description=description, project_id=int(project_id))
    except (TogglApiError, OSError, ValueError) as exc:
        logger.warning("Unable to start Toggl timer for attempt %s: %s", attempt.id, exc)
        return
    extra = _append_entry_id(
        {
            "paused": False,
            "description": description,
            "project_id": int(project_id),
        },
        entry_id,
    )
    _upsert_sync_ref(session, attempt.id, toggl_entry_id=entry_id, extra=extra)


def pause_study_timer(
    session: Session,
    attempt: Attempt,
    client: TogglTimerClient | None,
) -> None:
    sync_ref = get_attempt_sync_ref(session, attempt.id)
    extra = _extra_dict(sync_ref)
    stored_id = sync_ref.toggl_entry_id if sync_ref is not None else None
    if client is not None and stored_id and stored_id != LOCAL_ENTRY_ID:
        try:
            client.stop_entry(stored_id)
        except (TogglApiError, OSError) as exc:
            logger.warning("Unable to stop Toggl timer for attempt %s: %s", attempt.id, exc)
            raise
    extra["paused"] = True
    extra.setdefault("paused_total_ms", 0)
    if not extra.get("pause_started_at"):
        extra["pause_started_at"] = datetime.now(UTC).isoformat()
    entry_id = stored_id or LOCAL_ENTRY_ID
    _upsert_sync_ref(session, attempt.id, toggl_entry_id=entry_id, extra=extra)


def resume_study_timer(
    session: Session,
    attempt: Attempt,
    test: Test,
    client: TogglTimerClient | None,
) -> None:
    sync_ref = get_attempt_sync_ref(session, attempt.id)
    extra = _extra_dict(sync_ref)
    extra["paused"] = False
    extra["paused_total_ms"] = int(extra.get("paused_total_ms") or 0) + _elapsed_pause_ms(
        extra.get("pause_started_at"),
        datetime.now(UTC),
    )
    extra["pause_started_at"] = None
    if client is None:
        entry_id = sync_ref.toggl_entry_id if sync_ref is not None else LOCAL_ENTRY_ID
        _upsert_sync_ref(
            session,
            attempt.id,
            toggl_entry_id=entry_id or LOCAL_ENTRY_ID,
            extra=extra,
        )
        return

    description = extra.get("description") or timer_description(attempt.skill, test.title)
    project_id = (
        extra.get("project_id")
        or getattr(client, "project_id", None)
        or get_toggl_project_id()
    )
    entry_id = client.start_entry(description=str(description), project_id=int(project_id))
    extra["description"] = str(description)
    extra["project_id"] = int(project_id)
    extra = _append_entry_id(extra, entry_id)
    _upsert_sync_ref(session, attempt.id, toggl_entry_id=entry_id, extra=extra)


def stop_study_timer(
    session: Session,
    attempt: Attempt,
    client: TogglTimerClient | None,
) -> None:
    sync_ref = get_attempt_sync_ref(session, attempt.id)
    extra = _extra_dict(sync_ref)
    stored_id = sync_ref.toggl_entry_id if sync_ref is not None else None
    if client is not None and stored_id and stored_id != LOCAL_ENTRY_ID and not extra.get("paused"):
        try:
            client.stop_entry(stored_id)
        except (TogglApiError, OSError) as exc:
            logger.warning("Unable to stop Toggl timer for attempt %s: %s", attempt.id, exc)
    extra["paused"] = True
    extra["stopped"] = True
    extra.setdefault("paused_total_ms", 0)
    extra.setdefault("pause_started_at", datetime.now(UTC).isoformat())
    if sync_ref is not None or stored_id:
        _upsert_sync_ref(
            session,
            attempt.id,
            toggl_entry_id=stored_id or LOCAL_ENTRY_ID,
            extra=extra,
        )
