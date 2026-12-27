from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from ielts_api.api_models import (
    ReviewListResponse,
    ReviewRecord,
    ReviewWriteRequest,
    WeaknessLinkListResponse,
    WeaknessLinkRecord,
    WeaknessLinkWrite,
)
from ielts_api.db.enums import AttemptStatus
from ielts_api.db.models import Attempt, Review, WeaknessLink
from ielts_api.db.session import get_db
from ielts_api.schema.enums import Skill
from ielts_api.weaknesses import refresh_recurring_weaknesses

router = APIRouter(tags=["reviews"])
DbSession = Annotated[Session, Depends(get_db)]
REVIEWABLE_STATUSES = {AttemptStatus.SUBMITTED, AttemptStatus.REVIEWED}


def _as_float(value: Decimal | None) -> float | None:
    if value is None:
        return None
    return float(value)


def _as_decimal(value: float | None) -> Decimal | None:
    if value is None:
        return None
    return Decimal(str(value))


def serialize_weakness_link(link: WeaknessLink) -> WeaknessLinkRecord:
    return WeaknessLinkRecord(
        id=link.id,
        review_id=link.review_id,
        attempt_id=link.attempt_id,
        skill=link.skill,
        question_type=link.question_type,
        book=link.book,
        unit=link.unit,
        note=link.note,
        created_at=link.created_at,
    )


def serialize_review(review: Review) -> ReviewRecord:
    links = sorted(review.weakness_links, key=lambda item: item.created_at)
    return ReviewRecord(
        id=review.id,
        attempt_id=review.attempt_id,
        skill=review.skill,
        raw_score=_as_float(review.raw_score),
        band_score=_as_float(review.band_score),
        feedback=review.feedback,
        summary=review.summary,
        created_at=review.created_at,
        updated_at=review.updated_at,
        weakness_links=[serialize_weakness_link(link) for link in links],
    )


def _review_query():
    return select(Review).options(selectinload(Review.weakness_links))


def _get_attempt(session: Session, attempt_id: UUID) -> Attempt:
    attempt = session.get(Attempt, attempt_id)
    if attempt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attempt not found")
    return attempt


def _get_review(session: Session, review_id: UUID) -> Review:
    review = session.scalar(_review_query().where(Review.id == review_id))
    if review is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review not found")
    return review


def _get_review_for_attempt(session: Session, attempt_id: UUID) -> Review:
    review = session.scalar(_review_query().where(Review.attempt_id == attempt_id))
    if review is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Review not found")
    return review


def _require_reviewable(attempt: Attempt) -> None:
    if attempt.status not in REVIEWABLE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Attempt must be submitted before it can be reviewed",
        )


def _normalized_link(payload: WeaknessLinkWrite) -> WeaknessLinkWrite:
    book = payload.book.strip()
    unit = payload.unit.strip()
    if not book or not unit:
        raise HTTPException(
            status_code=422,
            detail="Weakness links require a book and Unit",
        )
    return WeaknessLinkWrite(
        book=book,
        unit=unit,
        question_type=payload.question_type,
        note=payload.note,
    )


def _replace_weakness_links(
    session: Session,
    review: Review,
    payloads: list[WeaknessLinkWrite],
) -> None:
    session.execute(delete(WeaknessLink).where(WeaknessLink.review_id == review.id))
    session.flush()
    session.expire(review, ["weakness_links"])
    for payload in payloads:
        normalized = _normalized_link(payload)
        session.add(
            WeaknessLink(
                review_id=review.id,
                attempt_id=review.attempt_id,
                skill=review.skill,
                question_type=normalized.question_type,
                book=normalized.book,
                unit=normalized.unit,
                note=normalized.note,
            )
        )


def _apply_review_scores(attempt: Attempt, payload: ReviewWriteRequest) -> None:
    now = datetime.now(UTC)
    attempt.status = AttemptStatus.REVIEWED
    if attempt.reviewed_at is None:
        attempt.reviewed_at = now
    if payload.raw_score is not None:
        attempt.raw_score = _as_decimal(payload.raw_score)
    if payload.band_score is not None:
        attempt.band_score = _as_decimal(payload.band_score)


def _write_review(
    session: Session,
    attempt: Attempt,
    payload: ReviewWriteRequest,
    *,
    existing: Review | None,
) -> Review:
    _require_reviewable(attempt)
    feedback = payload.feedback.model_dump(mode="json")
    if existing is None:
        review = Review(
            attempt_id=attempt.id,
            skill=attempt.skill,
            raw_score=_as_decimal(payload.raw_score),
            band_score=_as_decimal(payload.band_score),
            feedback=feedback,
            summary=payload.summary,
        )
        session.add(review)
        session.flush()
    else:
        review = existing
        review.raw_score = _as_decimal(payload.raw_score)
        review.band_score = _as_decimal(payload.band_score)
        review.feedback = feedback
        review.summary = payload.summary
        session.flush()

    _replace_weakness_links(session, review, payload.weakness_links)
    _apply_review_scores(attempt, payload)
    session.flush()
    refresh_recurring_weaknesses(session)
    session.refresh(review)
    return _get_review(session, review.id)


@router.get("/reviews", response_model=ReviewListResponse)
def list_reviews(
    session: DbSession,
    skill: Skill | None = None,
    attempt_id: UUID | None = None,
) -> ReviewListResponse:
    query = _review_query().order_by(Review.created_at.desc())
    if skill is not None:
        query = query.where(Review.skill == skill)
    if attempt_id is not None:
        query = query.where(Review.attempt_id == attempt_id)
    reviews = list(session.scalars(query))
    return ReviewListResponse(items=[serialize_review(review) for review in reviews])


@router.get("/reviews/{review_id}", response_model=ReviewRecord)
def get_review(review_id: UUID, session: DbSession) -> ReviewRecord:
    return serialize_review(_get_review(session, review_id))


@router.get("/attempts/{attempt_id}/review", response_model=ReviewRecord)
def get_attempt_review(attempt_id: UUID, session: DbSession) -> ReviewRecord:
    _get_attempt(session, attempt_id)
    return serialize_review(_get_review_for_attempt(session, attempt_id))


@router.post(
    "/attempts/{attempt_id}/review",
    response_model=ReviewRecord,
    status_code=status.HTTP_201_CREATED,
)
def create_attempt_review(
    attempt_id: UUID,
    payload: ReviewWriteRequest,
    session: DbSession,
) -> ReviewRecord:
    attempt = _get_attempt(session, attempt_id)
    existing = session.scalar(select(Review.id).where(Review.attempt_id == attempt.id))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A review already exists for this attempt",
        )
    try:
        review = _write_review(session, attempt, payload, existing=None)
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A review already exists for this attempt",
        ) from exc
    return serialize_review(review)


@router.put("/attempts/{attempt_id}/review", response_model=ReviewRecord)
def upsert_attempt_review(
    attempt_id: UUID,
    payload: ReviewWriteRequest,
    session: DbSession,
) -> ReviewRecord:
    attempt = _get_attempt(session, attempt_id)
    existing = session.scalar(_review_query().where(Review.attempt_id == attempt.id))
    review = _write_review(session, attempt, payload, existing=existing)
    return serialize_review(review)


@router.get("/reviews/{review_id}/weakness-links", response_model=WeaknessLinkListResponse)
def list_review_weakness_links(review_id: UUID, session: DbSession) -> WeaknessLinkListResponse:
    review = _get_review(session, review_id)
    links = sorted(review.weakness_links, key=lambda item: item.created_at)
    return WeaknessLinkListResponse(items=[serialize_weakness_link(link) for link in links])


@router.post(
    "/reviews/{review_id}/weakness-links",
    response_model=WeaknessLinkRecord,
    status_code=status.HTTP_201_CREATED,
)
def create_review_weakness_link(
    review_id: UUID,
    payload: WeaknessLinkWrite,
    session: DbSession,
) -> WeaknessLinkRecord:
    review = _get_review(session, review_id)
    normalized = _normalized_link(payload)
    link = WeaknessLink(
        review_id=review.id,
        attempt_id=review.attempt_id,
        skill=review.skill,
        question_type=normalized.question_type,
        book=normalized.book,
        unit=normalized.unit,
        note=normalized.note,
    )
    session.add(link)
    session.flush()
    refresh_recurring_weaknesses(session)
    session.refresh(link)
    return serialize_weakness_link(link)


@router.get("/weakness-links", response_model=WeaknessLinkListResponse)
def list_weakness_links(
    session: DbSession,
    attempt_id: UUID | None = None,
    review_id: UUID | None = None,
    skill: Annotated[Skill | None, Query()] = None,
) -> WeaknessLinkListResponse:
    query = select(WeaknessLink).order_by(WeaknessLink.created_at.asc())
    if attempt_id is not None:
        query = query.where(WeaknessLink.attempt_id == attempt_id)
    if review_id is not None:
        query = query.where(WeaknessLink.review_id == review_id)
    if skill is not None:
        query = query.where(WeaknessLink.skill == skill)
    links = list(session.scalars(query))
    return WeaknessLinkListResponse(items=[serialize_weakness_link(link) for link in links])
