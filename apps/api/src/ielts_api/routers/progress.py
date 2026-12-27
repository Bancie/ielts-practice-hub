from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ielts_api.api_models import (
    LinearSyncResponse,
    ProgressResponse,
    RecurringWeaknessListResponse,
    RecurringWeaknessRecord,
)
from ielts_api.db.session import get_db
from ielts_api.linear import LinearApiError, LinearIssueClient, get_optional_linear_client
from ielts_api.linear_sync import sync_recurring_weaknesses_to_linear
from ielts_api.progress import (
    build_progress,
    list_current_recurring_weaknesses,
    serialize_recurring_weakness,
    sync_refs_for_weaknesses,
)
from ielts_api.weaknesses import RECURRING_ATTEMPT_THRESHOLD

router = APIRouter(tags=["progress"])
DbSession = Annotated[Session, Depends(get_db)]
OptionalLinearClient = Annotated[LinearIssueClient | None, Depends(get_optional_linear_client)]


@router.get("/progress", response_model=ProgressResponse)
def get_progress(session: DbSession) -> ProgressResponse:
    return ProgressResponse.model_validate(build_progress(session))


@router.get("/weaknesses/recurring", response_model=RecurringWeaknessListResponse)
def list_recurring_weaknesses(session: DbSession) -> RecurringWeaknessListResponse:
    rows = list_current_recurring_weaknesses(session)
    refs = sync_refs_for_weaknesses(session, [row.id for row in rows])
    return RecurringWeaknessListResponse(
        items=[
            RecurringWeaknessRecord.model_validate(
                serialize_recurring_weakness(row, refs.get(row.id))
            )
            for row in rows
        ],
        recurring_attempt_threshold=RECURRING_ATTEMPT_THRESHOLD,
    )


@router.post("/progress/sync-linear", response_model=LinearSyncResponse)
def sync_progress_linear(
    session: DbSession,
    linear: OptionalLinearClient,
) -> LinearSyncResponse:
    try:
        result = sync_recurring_weaknesses_to_linear(session, linear)
    except LinearApiError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to sync recurring weaknesses to Linear",
        ) from exc
    return LinearSyncResponse.model_validate(result)
