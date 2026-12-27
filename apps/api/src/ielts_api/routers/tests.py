from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ielts_api.api_models import (
    TestCreateRequest,
    TestListResponse,
    TestListStatus,
    TestPatchRequest,
    TestRecord,
    TestReplaceRequest,
)
from ielts_api.db.enums import TestStatus
from ielts_api.db.models import Attempt, Test
from ielts_api.db.session import get_db
from ielts_api.payloads import learner_payload
from ielts_api.schema.enums import Skill, TestMode
from ielts_api.schema.validator import SchemaValidationError, validate_test_document
from ielts_api.storage import MediaStorage, get_optional_media_storage, validate_saved_media

router = APIRouter(prefix="/tests", tags=["tests"])
DbSession = Annotated[Session, Depends(get_db)]
OptionalMediaStorage = Annotated[MediaStorage | None, Depends(get_optional_media_storage)]


def serialize_test(test: Test, *, include_keys: bool) -> TestRecord:
    payload = test.payload if include_keys else learner_payload(test.payload)
    return TestRecord(
        id=test.id,
        slug=test.slug,
        skill=test.skill,
        status=test.status,
        title=test.title,
        source=test.source,
        mode=test.mode,
        duration_sec=test.duration_sec,
        schema_version=test.schema_version,
        payload=payload,
        media_refs=test.media_refs,
        published_at=test.published_at,
        created_at=test.created_at,
        updated_at=test.updated_at,
    )


def _validated_document(payload: dict) -> dict:
    try:
        document = validate_test_document(payload)
    except SchemaValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return document.model_dump(mode="json")


def _apply_document(test: Test, payload: dict) -> None:
    meta = payload["meta"]
    test.slug = meta["id"]
    test.skill = Skill(meta["skill"])
    test.title = meta["title"]
    test.source = meta["source"]
    test.mode = TestMode(meta["mode"])
    test.duration_sec = meta["duration_sec"]
    test.schema_version = payload["schema_version"]
    test.payload = payload


def _set_status(test: Test, new_status: TestStatus) -> None:
    test.status = new_status
    if new_status == TestStatus.PUBLISHED and test.published_at is None:
        test.published_at = datetime.now(UTC)
    if new_status == TestStatus.DRAFT:
        test.published_at = None


def _get_test(session: Session, test_id: UUID) -> Test:
    test = session.get(Test, test_id)
    if test is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found")
    return test


@router.get("", response_model=TestListResponse)
def list_tests(
    session: DbSession,
    skill: Skill | None = None,
    status_filter: Annotated[TestListStatus, Query(alias="status")] = "published",
) -> TestListResponse:
    query = select(Test).order_by(Test.created_at.desc())
    if skill is not None:
        query = query.where(Test.skill == skill)
    if status_filter != "all":
        query = query.where(Test.status == TestStatus(status_filter))
    tests = list(session.scalars(query))
    include_keys = status_filter != "published"
    return TestListResponse(
        items=[serialize_test(test, include_keys=include_keys) for test in tests]
    )


@router.post("", response_model=TestRecord, status_code=status.HTTP_201_CREATED)
def create_test(
    payload: TestCreateRequest,
    session: DbSession,
    storage: OptionalMediaStorage,
) -> TestRecord:
    document = _validated_document(payload.document.model_dump(mode="json"))
    validate_saved_media(document, payload.media_refs, storage=storage)
    test = Test()
    _apply_document(test, document)
    test.media_refs = payload.media_refs
    _set_status(test, payload.status)
    session.add(test)
    try:
        session.flush()
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A test with this slug already exists",
        ) from exc
    session.refresh(test)
    return serialize_test(test, include_keys=True)


@router.get("/{test_id}", response_model=TestRecord)
def get_test(
    test_id: UUID,
    session: DbSession,
    include_keys: bool = False,
) -> TestRecord:
    test = _get_test(session, test_id)
    show_keys = include_keys or test.status == TestStatus.DRAFT
    return serialize_test(test, include_keys=show_keys)


@router.put("/{test_id}", response_model=TestRecord)
def replace_test(
    test_id: UUID,
    payload: TestReplaceRequest,
    session: DbSession,
    storage: OptionalMediaStorage,
) -> TestRecord:
    test = _get_test(session, test_id)
    document = _validated_document(payload.document.model_dump(mode="json"))
    media_refs = payload.media_refs if payload.media_refs is not None else test.media_refs
    validate_saved_media(document, media_refs, storage=storage)
    _apply_document(test, document)
    if payload.media_refs is not None:
        test.media_refs = payload.media_refs
    if payload.status is not None:
        _set_status(test, payload.status)
    try:
        session.flush()
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A test with this slug already exists",
        ) from exc
    session.refresh(test)
    return serialize_test(test, include_keys=True)


@router.patch("/{test_id}", response_model=TestRecord)
def patch_test(
    test_id: UUID,
    payload: TestPatchRequest,
    session: DbSession,
    storage: OptionalMediaStorage,
) -> TestRecord:
    test = _get_test(session, test_id)
    document = test.payload
    if payload.document is not None:
        document = _validated_document(payload.document.model_dump(mode="json"))
        _apply_document(test, document)
    media_refs = payload.media_refs if payload.media_refs is not None else test.media_refs
    if payload.document is not None or payload.media_refs is not None:
        validate_saved_media(document, media_refs, storage=storage)
    if payload.media_refs is not None:
        test.media_refs = payload.media_refs
    if payload.status is not None:
        _set_status(test, payload.status)
    try:
        session.flush()
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A test with this slug already exists",
        ) from exc
    session.refresh(test)
    return serialize_test(test, include_keys=True)


@router.delete("/{test_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_test(test_id: UUID, session: DbSession) -> Response:
    test = _get_test(session, test_id)
    existing_attempt = session.scalar(select(Attempt.id).where(Attempt.test_id == test.id).limit(1))
    if existing_attempt is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a test that already has attempts",
        )
    session.delete(test)
    session.flush()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
