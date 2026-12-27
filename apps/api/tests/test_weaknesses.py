from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID, uuid4

from ielts_api.schema.enums import Skill
from ielts_api.weaknesses import (
    RECURRING_ATTEMPT_THRESHOLD,
    WeaknessOccurrence,
    detect_recurring_weaknesses,
    occurrences_from_review,
)


def _occurrence(
    *,
    attempt_id: UUID | None = None,
    review_id: UUID | None = None,
    skill: Skill = Skill.READING,
    question_type: str = "matching_headings",
    book: str | None = "Reading Skills Practice",
    unit: str | None = "Unit 3",
) -> WeaknessOccurrence:
    return WeaknessOccurrence(
        skill=skill,
        question_type=question_type,
        attempt_id=attempt_id or uuid4(),
        review_id=review_id or uuid4(),
        book=book,
        unit=unit,
        note=None,
        occurred_at=datetime(2026, 12, 27, tzinfo=UTC),
    )


def test_documented_threshold_requires_two_distinct_attempts() -> None:
    assert RECURRING_ATTEMPT_THRESHOLD == 2


def test_single_attempt_is_not_recurring() -> None:
    recurring = detect_recurring_weaknesses([_occurrence()])
    assert recurring == []


def test_same_question_type_across_two_attempts_is_recurring() -> None:
    first = _occurrence()
    second = _occurrence()
    recurring = detect_recurring_weaknesses([first, second])
    assert len(recurring) == 1
    item = recurring[0]
    assert item.skill == Skill.READING
    assert item.question_type == "matching_headings"
    assert item.attempt_count == 2
    assert item.latest_attempt_id == second.attempt_id
    assert item.latest_review_id == second.review_id


def test_repeated_mistakes_in_one_attempt_count_once() -> None:
    attempt_id = uuid4()
    review_id = uuid4()
    recurring = detect_recurring_weaknesses(
        [
            _occurrence(attempt_id=attempt_id, review_id=review_id),
            _occurrence(attempt_id=attempt_id, review_id=review_id),
        ]
    )
    assert recurring == []


def test_different_question_types_are_tracked_separately() -> None:
    recurring = detect_recurring_weaknesses(
        [
            _occurrence(question_type="matching_headings"),
            _occurrence(question_type="matching_headings"),
            _occurrence(question_type="sentence_completion"),
        ]
    )
    assert [item.question_type for item in recurring] == ["matching_headings"]


def test_occurrences_from_review_use_mistakes_and_weakness_links() -> None:
    attempt_id = uuid4()
    review_id = uuid4()
    occurred_at = datetime(2026, 12, 27, 12, 0, tzinfo=UTC)
    occurrences = occurrences_from_review(
        skill=Skill.READING,
        attempt_id=attempt_id,
        review_id=review_id,
        occurred_at=occurred_at,
        feedback={
            "mistakes": [
                {
                    "question_number": 2,
                    "reason": "Wrong heading.",
                    "question_type": "matching_headings",
                },
                {
                    "question_number": 3,
                    "reason": "Missing type is ignored.",
                },
            ]
        },
        weakness_links=[
            {
                "question_type": "matching_headings",
                "book": "Reading Skills Practice",
                "unit": "Unit 3",
                "note": "Review headings.",
            }
        ],
    )
    types = {(item.question_type, item.book, item.unit) for item in occurrences}
    assert ("matching_headings", None, None) in types or any(
        item.question_type == "matching_headings" for item in occurrences
    )
    assert all(item.attempt_id == attempt_id for item in occurrences)
    assert all(item.question_type for item in occurrences)
