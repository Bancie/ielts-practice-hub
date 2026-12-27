from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ielts_api.api_models import AttemptAnswersRequest, AttemptRecord, AttemptSubmitRequest
from ielts_api.db.enums import AttemptStatus, TestStatus
from ielts_api.db.models import Attempt, Test
from ielts_api.db.session import get_db
from ielts_api.grading.listening import grade_listening_attempt
from ielts_api.grading.reading import grade_reading_attempt
from ielts_api.routers.tests import serialize_test
from ielts_api.schema.enums import Skill
from ielts_api.schema.validator import validate_test_document
from ielts_api.speaking import SpeakingAnswerError, validate_speaking_answers
from ielts_api.storage import MediaStorage, get_optional_media_storage, validate_saved_media
from ielts_api.study_timer import (
    pause_study_timer,
    resume_study_timer,
    start_study_timer,
    stop_study_timer,
    timer_pause_state,
)
from ielts_api.toggl import TogglApiError, TogglTimerClient, get_optional_toggl_client

router = APIRouter(tags=["attempts"])
DbSession = Annotated[Session, Depends(get_db)]
OptionalMediaStorage = Annotated[MediaStorage | None, Depends(get_optional_media_storage)]
OptionalTogglClient = Annotated[TogglTimerClient | None, Depends(get_optional_toggl_client)]
SUPPORTED_SKILLS = {Skill.LISTENING, Skill.READING, Skill.SPEAKING, Skill.WRITING}


def _as_float(value: Decimal | None) -> float | None:
    if value is None:
        return None
    return float(value)


def serialize_attempt(
    attempt: Attempt,
    *,
    include_test: bool = True,
    session: Session | None = None,
) -> AttemptRecord:
    test_record = None
    if include_test and attempt.test is not None:
        test_record = serialize_test(attempt.test, include_keys=False)
    timer_paused = False
    timer_paused_ms = 0
    timer_pause_started_at = None
    if session is not None:
        timer_paused, timer_paused_ms, timer_pause_started_at = timer_pause_state(
            session,
            attempt.id,
        )
    return AttemptRecord(
        id=attempt.id,
        test_id=attempt.test_id,
        skill=attempt.skill,
        status=attempt.status,
        answers=attempt.answers,
        media_refs=attempt.media_refs,
        raw_score=_as_float(attempt.raw_score),
        band_score=_as_float(attempt.band_score),
        started_at=attempt.started_at,
        submitted_at=attempt.submitted_at,
        reviewed_at=attempt.reviewed_at,
        updated_at=attempt.updated_at,
        timer_paused=timer_paused,
        timer_paused_ms=timer_paused_ms,
        timer_pause_started_at=timer_pause_started_at,
        test=test_record,
    )


def _get_attempt(session: Session, attempt_id: UUID) -> Attempt:
    attempt = session.get(Attempt, attempt_id)
    if attempt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attempt not found")
    return attempt


def _require_in_progress(attempt: Attempt) -> None:
    if attempt.status != AttemptStatus.IN_PROGRESS:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Attempt is no longer in progress",
        )


def _validate_answers(
    skill: Skill,
    answers: dict[str, Any],
    *,
    speaking_payload: dict[str, Any] | None = None,
    require_complete_speaking: bool = False,
) -> dict[str, Any]:
    if skill == Skill.SPEAKING:
        try:
            return validate_speaking_answers(
                answers,
                speaking_payload=speaking_payload,
                require_complete=require_complete_speaking,
            )
        except SpeakingAnswerError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    if skill == Skill.WRITING:
        allowed = {"task1", "task2"}
        extra = set(answers) - allowed
        if extra:
            raise HTTPException(
                status_code=422,
                detail="Writing answers may only include task1 and task2",
            )
        for key, value in answers.items():
            if value is not None and not isinstance(value, str):
                raise HTTPException(
                    status_code=422,
                    detail=f"Writing answer {key} must be a string",
                )
    return answers


@router.post(
    "/tests/{test_id}/attempts",
    response_model=AttemptRecord,
    status_code=status.HTTP_201_CREATED,
)
def create_attempt(
    test_id: UUID,
    session: DbSession,
    toggl: OptionalTogglClient,
) -> AttemptRecord:
    test = session.get(Test, test_id)
    if test is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found")
    if test.status != TestStatus.PUBLISHED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Attempts can only be started on published tests",
        )
    if test.skill not in SUPPORTED_SKILLS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only Listening, Reading, Speaking, and Writing attempts are supported",
        )

    attempt = Attempt(
        test_id=test.id,
        skill=test.skill,
        status=AttemptStatus.IN_PROGRESS,
        answers={},
    )
    session.add(attempt)
    session.flush()
    start_study_timer(session, attempt, test, toggl)
    session.refresh(attempt)
    attempt.test = test
    return serialize_attempt(attempt, session=session)


@router.get("/attempts/{attempt_id}", response_model=AttemptRecord)
def get_attempt(attempt_id: UUID, session: DbSession) -> AttemptRecord:
    attempt = _get_attempt(session, attempt_id)
    return serialize_attempt(attempt, session=session)


@router.patch("/attempts/{attempt_id}", response_model=AttemptRecord)
def autosave_attempt(
    attempt_id: UUID,
    payload: AttemptAnswersRequest,
    session: DbSession,
    storage: OptionalMediaStorage,
) -> AttemptRecord:
    attempt = _get_attempt(session, attempt_id)
    _require_in_progress(attempt)
    speaking_payload = None
    if attempt.skill == Skill.SPEAKING and attempt.test is not None:
        speaking_payload = (attempt.test.payload or {}).get("speaking")
    attempt.answers = _validate_answers(
        attempt.skill,
        payload.answers,
        speaking_payload=speaking_payload if isinstance(speaking_payload, dict) else None,
    )
    media_refs = payload.media_refs if payload.media_refs is not None else attempt.media_refs
    validate_saved_media(attempt.answers, media_refs, storage=storage)
    if payload.media_refs is not None:
        attempt.media_refs = payload.media_refs
    session.flush()
    session.refresh(attempt)
    return serialize_attempt(attempt, session=session)


@router.post("/attempts/{attempt_id}/pause", response_model=AttemptRecord)
def pause_attempt(
    attempt_id: UUID,
    session: DbSession,
    toggl: OptionalTogglClient,
) -> AttemptRecord:
    attempt = _get_attempt(session, attempt_id)
    _require_in_progress(attempt)
    try:
        pause_study_timer(session, attempt, toggl)
    except TogglApiError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to stop the study timer",
        ) from exc
    session.refresh(attempt)
    return serialize_attempt(attempt, session=session)


@router.post("/attempts/{attempt_id}/resume", response_model=AttemptRecord)
def resume_attempt(
    attempt_id: UUID,
    session: DbSession,
    toggl: OptionalTogglClient,
) -> AttemptRecord:
    attempt = _get_attempt(session, attempt_id)
    _require_in_progress(attempt)
    test = attempt.test
    if test is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found")
    try:
        resume_study_timer(session, attempt, test, toggl)
    except TogglApiError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to start the study timer",
        ) from exc
    session.refresh(attempt)
    return serialize_attempt(attempt, session=session)


@router.post("/attempts/{attempt_id}/submit", response_model=AttemptRecord)
def submit_attempt(
    attempt_id: UUID,
    session: DbSession,
    storage: OptionalMediaStorage,
    toggl: OptionalTogglClient,
    payload: AttemptSubmitRequest | None = None,
) -> AttemptRecord:
    attempt = _get_attempt(session, attempt_id)
    _require_in_progress(attempt)
    speaking_payload = None
    if attempt.skill == Skill.SPEAKING and attempt.test is not None:
        speaking_payload = (attempt.test.payload or {}).get("speaking")
    speaking_payload = speaking_payload if isinstance(speaking_payload, dict) else None
    if payload is not None and payload.answers is not None:
        attempt.answers = _validate_answers(
            attempt.skill,
            payload.answers,
            speaking_payload=speaking_payload,
            require_complete_speaking=attempt.skill == Skill.SPEAKING,
        )
    elif attempt.skill == Skill.SPEAKING:
        attempt.answers = _validate_answers(
            attempt.skill,
            attempt.answers,
            speaking_payload=speaking_payload,
            require_complete_speaking=True,
        )
    media_refs = attempt.media_refs
    if payload is not None and payload.media_refs is not None:
        media_refs = payload.media_refs
        attempt.media_refs = payload.media_refs
    validate_saved_media(attempt.answers, media_refs, storage=storage)

    now = datetime.now(UTC)
    attempt.submitted_at = now

    if attempt.skill == Skill.READING:
        document = validate_test_document(attempt.test.payload)
        graded = grade_reading_attempt(document, attempt.answers)
        attempt.raw_score = Decimal(graded.raw_score)
        attempt.band_score = graded.band_score
        attempt.status = AttemptStatus.REVIEWED
        attempt.reviewed_at = now
    elif attempt.skill == Skill.LISTENING:
        document = validate_test_document(attempt.test.payload)
        graded = grade_listening_attempt(document, attempt.answers)
        attempt.raw_score = Decimal(graded.raw_score)
        attempt.band_score = graded.band_score
        attempt.status = AttemptStatus.REVIEWED
        attempt.reviewed_at = now
    else:
        attempt.status = AttemptStatus.SUBMITTED
        attempt.raw_score = None
        attempt.band_score = None

    stop_study_timer(session, attempt, toggl)
    session.flush()
    session.refresh(attempt)
    return serialize_attempt(attempt, session=session)
