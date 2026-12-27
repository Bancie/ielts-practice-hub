from __future__ import annotations

from collections import defaultdict
from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ielts_api.db.enums import AttemptStatus, SyncEntityType
from ielts_api.db.models import Attempt, RecurringWeakness, Review, SyncRef
from ielts_api.grading.listening import grade_listening_attempt
from ielts_api.grading.reading import grade_reading_attempt
from ielts_api.linear import linear_is_configured
from ielts_api.schema.enums import Skill
from ielts_api.schema.validator import SchemaValidationError, validate_test_document
from ielts_api.weaknesses import RECURRING_ATTEMPT_THRESHOLD, refresh_recurring_weaknesses

SCORED_STATUSES = {AttemptStatus.SUBMITTED, AttemptStatus.REVIEWED}


def _as_float(value: Decimal | float | None) -> float | None:
    if value is None:
        return None
    return float(value)


def _accuracy_from_raw(raw_score: Decimal | float | None) -> float | None:
    if raw_score is None:
        return None
    return round(float(raw_score) / 40, 4)


def _recorded_at(attempt: Attempt, review: Review | None) -> datetime:
    if review is not None:
        return review.created_at
    if attempt.reviewed_at is not None:
        return attempt.reviewed_at
    if attempt.submitted_at is not None:
        return attempt.submitted_at
    return attempt.started_at


def _question_type_for_reading(payload: dict[str, Any], number: int) -> str | None:
    reading = payload.get("reading") or {}
    for passage in reading.get("passages") or []:
        for group in passage.get("question_groups") or []:
            for question in group.get("questions") or []:
                if question.get("number") == number:
                    question_type = group.get("type")
                    return str(question_type) if question_type else None
    return None


def _question_type_for_listening(payload: dict[str, Any], number: int) -> str | None:
    listening = payload.get("listening") or {}
    for part in listening.get("parts") or []:
        for group in part.get("question_groups") or []:
            for question in group.get("questions") or []:
                if question.get("number") == number:
                    question_type = group.get("type")
                    return str(question_type) if question_type else None
    return None


def _linear_fields(sync_ref: SyncRef | None) -> dict[str, str | None]:
    extra = sync_ref.extra if sync_ref is not None and isinstance(sync_ref.extra, dict) else {}
    return {
        "linear_issue_id": sync_ref.linear_issue_id if sync_ref is not None else None,
        "linear_issue_identifier": extra.get("identifier")
        if isinstance(extra.get("identifier"), str)
        else None,
        "linear_issue_url": extra.get("url") if isinstance(extra.get("url"), str) else None,
    }


def serialize_recurring_weakness(
    row: RecurringWeakness,
    sync_ref: SyncRef | None,
) -> dict[str, Any]:
    payload = {
        "id": row.id,
        "skill": row.skill,
        "question_type": row.question_type,
        "attempt_count": row.attempt_count,
        "latest_attempt_id": row.latest_attempt_id,
        "latest_review_id": row.latest_review_id,
        "book": row.book,
        "unit": row.unit,
        "note": row.note,
    }
    payload.update(_linear_fields(sync_ref))
    return payload


def list_current_recurring_weaknesses(session: Session) -> list[RecurringWeakness]:
    rows = refresh_recurring_weaknesses(session)
    return [row for row in rows if row.attempt_count >= RECURRING_ATTEMPT_THRESHOLD]


def sync_refs_for_weaknesses(
    session: Session,
    weakness_ids: list[UUID],
) -> dict[UUID, SyncRef]:
    if not weakness_ids:
        return {}
    refs = session.scalars(
        select(SyncRef).where(
            SyncRef.entity_type == SyncEntityType.RECURRING_WEAKNESS,
            SyncRef.entity_id.in_(weakness_ids),
        )
    )
    return {ref.entity_id: ref for ref in refs}


def build_progress(session: Session) -> dict[str, Any]:
    attempts = list(
        session.scalars(
            select(Attempt)
            .options(selectinload(Attempt.test), selectinload(Attempt.review))
            .where(Attempt.status.in_(SCORED_STATUSES))
            .order_by(Attempt.submitted_at.asc().nulls_last(), Attempt.started_at.asc())
        )
    )
    reviews = {
        review.attempt_id: review
        for review in session.scalars(
            select(Review).options(selectinload(Review.weakness_links))
        )
    }

    skill_points: dict[Skill, list[dict[str, Any]]] = defaultdict(list)
    type_points: dict[tuple[Skill, str], list[dict[str, Any]]] = defaultdict(list)

    for attempt in attempts:
        review = reviews.get(attempt.id) or attempt.review
        if review is not None and review.raw_score is not None:
            raw_score = review.raw_score
        else:
            raw_score = attempt.raw_score
        if review is not None and review.band_score is not None:
            band_score = review.band_score
        else:
            band_score = attempt.band_score
        if raw_score is None and band_score is None:
            continue
        recorded_at = _recorded_at(attempt, review)
        skill_points[attempt.skill].append(
            {
                "attempt_id": attempt.id,
                "recorded_at": recorded_at,
                "raw_score": _as_float(raw_score),
                "band_score": _as_float(band_score),
                "accuracy": _accuracy_from_raw(raw_score)
                if attempt.skill in {Skill.LISTENING, Skill.READING}
                else None,
            }
        )
        _append_question_type_points(attempt, review, recorded_at, type_points)

    recurring = list_current_recurring_weaknesses(session)
    refs = sync_refs_for_weaknesses(session, [row.id for row in recurring])
    return {
        "recurring_attempt_threshold": RECURRING_ATTEMPT_THRESHOLD,
        "linear_configured": linear_is_configured(),
        "skills": [
            {"skill": skill, "points": points}
            for skill, points in sorted(skill_points.items(), key=lambda item: item[0].value)
        ],
        "question_types": [
            {"skill": skill, "question_type": question_type, "points": points}
            for (skill, question_type), points in sorted(
                type_points.items(),
                key=lambda item: (item[0][0].value, item[0][1]),
            )
        ],
        "recurring_weaknesses": [
            serialize_recurring_weakness(row, refs.get(row.id)) for row in recurring
        ],
    }


def _append_question_type_points(
    attempt: Attempt,
    review: Review | None,
    recorded_at: datetime,
    type_points: dict[tuple[Skill, str], list[dict[str, Any]]],
) -> None:
    if attempt.skill in {Skill.LISTENING, Skill.READING} and attempt.test is not None:
        try:
            document = validate_test_document(attempt.test.payload)
        except (SchemaValidationError, ValueError):
            document = None
        if document is not None:
            if attempt.skill == Skill.READING:
                graded = grade_reading_attempt(document, attempt.answers)
                type_lookup = _question_type_for_reading
            else:
                graded = grade_listening_attempt(document, attempt.answers)
                type_lookup = _question_type_for_listening
            totals: dict[str, list[int]] = defaultdict(lambda: [0, 0])
            payload = attempt.test.payload or {}
            for question in graded.questions:
                question_type = type_lookup(payload, question.number)
                if not question_type:
                    continue
                totals[question_type][1] += 1
                if question.correct:
                    totals[question_type][0] += 1
            mistakes = {
                question_type: total - correct
                for question_type, (correct, total) in totals.items()
            }
            for question_type, (correct, total) in totals.items():
                type_points[(attempt.skill, question_type)].append(
                    {
                        "attempt_id": attempt.id,
                        "recorded_at": recorded_at,
                        "accuracy": round(correct / total, 4) if total else None,
                        "mistake_count": mistakes[question_type],
                    }
                )
            return

    counts: dict[str, int] = defaultdict(int)
    if review is not None:
        mistakes = review.feedback.get("mistakes") if isinstance(review.feedback, dict) else None
        if isinstance(mistakes, list):
            for mistake in mistakes:
                if not isinstance(mistake, dict):
                    continue
                question_type = mistake.get("question_type")
                if isinstance(question_type, str) and question_type.strip():
                    counts[question_type.strip()] += 1
        for link in review.weakness_links:
            if link.question_type:
                counts[link.question_type] = max(counts[link.question_type], 1)
    for question_type, mistake_count in counts.items():
        type_points[(attempt.skill, question_type)].append(
            {
                "attempt_id": attempt.id,
                "recorded_at": recorded_at,
                "accuracy": None,
                "mistake_count": mistake_count,
            }
        )
