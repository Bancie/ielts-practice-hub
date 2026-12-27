from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ielts_api.db.models import RecurringWeakness, Review
from ielts_api.schema.enums import Skill

# A weakness is recurring when the same skill and question type appear in
# mistakes or weakness links on at least this many distinct reviewed attempts.
RECURRING_ATTEMPT_THRESHOLD = 2


@dataclass(frozen=True)
class WeaknessOccurrence:
    skill: Skill
    question_type: str
    attempt_id: UUID
    review_id: UUID
    book: str | None
    unit: str | None
    note: str | None
    occurred_at: datetime
    sequence: int = 0


@dataclass(frozen=True)
class DetectedWeakness:
    skill: Skill
    question_type: str
    attempt_count: int
    latest_attempt_id: UUID
    latest_review_id: UUID
    book: str | None
    unit: str | None
    note: str | None
    occurred_at: datetime


def _clean_question_type(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned or None


def _mapping_value(item: object, key: str) -> Any:
    if isinstance(item, Mapping):
        return item.get(key)
    return getattr(item, key, None)


def occurrences_from_review(
    *,
    skill: Skill,
    attempt_id: UUID,
    review_id: UUID,
    occurred_at: datetime,
    feedback: Mapping[str, Any] | None,
    weakness_links: Sequence[object],
    sequence: int = 0,
) -> list[WeaknessOccurrence]:
    occurrences: list[WeaknessOccurrence] = []
    mistakes = []
    if isinstance(feedback, Mapping):
        raw_mistakes = feedback.get("mistakes")
        if isinstance(raw_mistakes, list):
            mistakes = raw_mistakes

    books_by_type: dict[str, tuple[str | None, str | None, str | None]] = {}
    for link in weakness_links:
        question_type = _clean_question_type(_mapping_value(link, "question_type"))
        if question_type is None:
            continue
        book = _mapping_value(link, "book")
        unit = _mapping_value(link, "unit")
        note = _mapping_value(link, "note")
        books_by_type[question_type] = (
            book.strip() if isinstance(book, str) and book.strip() else None,
            unit.strip() if isinstance(unit, str) and unit.strip() else None,
            note.strip() if isinstance(note, str) and note.strip() else None,
        )
        occurrences.append(
            WeaknessOccurrence(
                skill=skill,
                question_type=question_type,
                attempt_id=attempt_id,
                review_id=review_id,
                book=books_by_type[question_type][0],
                unit=books_by_type[question_type][1],
                note=books_by_type[question_type][2],
                occurred_at=occurred_at,
                sequence=sequence,
            )
        )

    for mistake in mistakes:
        if not isinstance(mistake, Mapping):
            continue
        question_type = _clean_question_type(mistake.get("question_type"))
        if question_type is None:
            continue
        book, unit, note = books_by_type.get(question_type, (None, None, None))
        occurrences.append(
            WeaknessOccurrence(
                skill=skill,
                question_type=question_type,
                attempt_id=attempt_id,
                review_id=review_id,
                book=book,
                unit=unit,
                note=note,
                occurred_at=occurred_at,
                sequence=sequence,
            )
        )
    return occurrences


def detect_recurring_weaknesses(
    occurrences: Iterable[WeaknessOccurrence],
    *,
    threshold: int = RECURRING_ATTEMPT_THRESHOLD,
) -> list[DetectedWeakness]:
    grouped: dict[tuple[Skill, str], list[WeaknessOccurrence]] = defaultdict(list)
    for occurrence in occurrences:
        grouped[(occurrence.skill, occurrence.question_type)].append(occurrence)

    detected: list[DetectedWeakness] = []
    for (skill, question_type), items in grouped.items():
        ordered = sorted(items, key=lambda item: (item.occurred_at, item.sequence))
        attempt_ids = {item.attempt_id for item in ordered}
        if len(attempt_ids) < threshold:
            continue
        latest = ordered[-1]
        book = next((item.book for item in reversed(ordered) if item.book), None)
        unit = next((item.unit for item in reversed(ordered) if item.unit), None)
        note = next((item.note for item in reversed(ordered) if item.note), None)
        detected.append(
            DetectedWeakness(
                skill=skill,
                question_type=question_type,
                attempt_count=len(attempt_ids),
                latest_attempt_id=latest.attempt_id,
                latest_review_id=latest.review_id,
                book=book,
                unit=unit,
                note=note,
                occurred_at=latest.occurred_at,
            )
        )
    detected.sort(key=lambda item: (item.skill.value, item.question_type))
    return detected


def collect_review_occurrences(session: Session) -> list[WeaknessOccurrence]:
    reviews = list(
        session.scalars(
            select(Review).options(
                selectinload(Review.weakness_links),
                selectinload(Review.attempt),
            )
        )
    )
    # Review.created_at uses transaction now(), so tests that share one
    # transaction would otherwise tie. Attempt.reviewed_at is set in Python.
    reviews.sort(
        key=lambda review: (
            review.attempt.reviewed_at or review.updated_at or review.created_at,
            review.attempt.submitted_at or review.attempt.started_at,
        )
    )
    occurrences: list[WeaknessOccurrence] = []
    for sequence, review in enumerate(reviews):
        occurred_at = review.attempt.reviewed_at or review.updated_at or review.created_at
        occurrences.extend(
            occurrences_from_review(
                skill=review.skill,
                attempt_id=review.attempt_id,
                review_id=review.id,
                occurred_at=occurred_at,
                feedback=review.feedback,
                weakness_links=review.weakness_links,
                sequence=sequence,
            )
        )
    return occurrences


def refresh_recurring_weaknesses(session: Session) -> list[RecurringWeakness]:
    detected = detect_recurring_weaknesses(collect_review_occurrences(session))
    existing = {
        (row.skill, row.question_type): row
        for row in session.scalars(select(RecurringWeakness))
    }
    seen: set[tuple[Skill, str]] = set()
    current: list[RecurringWeakness] = []
    for item in detected:
        key = (item.skill, item.question_type)
        seen.add(key)
        row = existing.get(key)
        if row is None:
            row = RecurringWeakness(
                skill=item.skill,
                question_type=item.question_type,
            )
            session.add(row)
        row.attempt_count = item.attempt_count
        row.latest_attempt_id = item.latest_attempt_id
        row.latest_review_id = item.latest_review_id
        row.book = item.book
        row.unit = item.unit
        row.note = item.note
        current.append(row)

    for key, row in existing.items():
        if key not in seen:
            row.attempt_count = 0
    session.flush()
    current.sort(key=lambda item: (item.skill.value, item.question_type))
    return current
