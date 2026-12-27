from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from ielts_api.grading.reading import QuestionGrade, scale_raw_score
from ielts_api.schema.models import Question, TestDocument
from ielts_api.schema.validator import normalize_answer_text

# Official IELTS Listening conversion, raw score out of 40.
# Academic and General Training share this table. Scores below band 4.0
# follow the same half-band steps used by IELTS partners.
_LISTENING_BANDS: tuple[tuple[int, Decimal], ...] = (
    (39, Decimal("9.0")),
    (37, Decimal("8.5")),
    (35, Decimal("8.0")),
    (32, Decimal("7.5")),
    (30, Decimal("7.0")),
    (26, Decimal("6.5")),
    (23, Decimal("6.0")),
    (18, Decimal("5.5")),
    (16, Decimal("5.0")),
    (13, Decimal("4.5")),
    (11, Decimal("4.0")),
    (8, Decimal("3.5")),
    (6, Decimal("3.0")),
    (4, Decimal("2.5")),
    (3, Decimal("2.0")),
    (2, Decimal("1.5")),
    (1, Decimal("1.0")),
    (0, Decimal("0.0")),
)


@dataclass(frozen=True)
class ListeningGradeResult:
    correct_count: int
    total_questions: int
    raw_score: int
    band_score: Decimal
    questions: list[QuestionGrade]


def listening_band(raw_score: int) -> Decimal:
    if raw_score < 0 or raw_score > 40:
        raise ValueError("Listening raw score must be between 0 and 40")
    for minimum, band in _LISTENING_BANDS:
        if raw_score >= minimum:
            return band
    return Decimal("0.0")


def grade_listening_attempt(
    document: TestDocument,
    answers: dict[str, Any] | None,
) -> ListeningGradeResult:
    if document.listening is None:
        raise ValueError("Listening grading requires a listening test document")

    given = answers or {}
    questions: list[QuestionGrade] = []
    for part in document.listening.parts:
        for group in part.question_groups:
            for question in group.questions:
                submitted = _lookup_answer(given, question.number)
                questions.append(
                    QuestionGrade(
                        number=question.number,
                        correct=_is_correct(question, submitted, group.word_limit),
                        given=submitted,
                        expected=question.answer_key,
                    )
                )

    correct_count = sum(1 for item in questions if item.correct)
    raw_score = scale_raw_score(correct_count=correct_count, total_questions=len(questions))
    return ListeningGradeResult(
        correct_count=correct_count,
        total_questions=len(questions),
        raw_score=raw_score,
        band_score=listening_band(raw_score),
        questions=questions,
    )


def _lookup_answer(answers: dict[str, Any], number: int) -> Any:
    if str(number) in answers:
        return answers[str(number)]
    if number in answers:
        return answers[number]
    return None


def _is_correct(question: Question, submitted: Any, word_limit: int | None) -> bool:
    submitted_values = _normalize_submitted(submitted)
    if not submitted_values:
        return False
    if word_limit is not None and any(
        len(value.split()) > word_limit for value in submitted_values
    ):
        return False

    expected_values = _expected_values(question)
    submitted_choices = {_choice_token(value) for value in submitted_values}
    expected_choices = {_choice_token(value) for value in expected_values}
    if isinstance(question.answer_key, list):
        return submitted_choices == expected_choices
    return (
        len(submitted_values) == 1
        and (
            submitted_values[0] in expected_values
            or submitted_choices == expected_choices
        )
    )


def _expected_values(question: Question) -> set[str]:
    values: set[str] = set()
    answer_key = question.answer_key
    if isinstance(answer_key, str):
        values.add(normalize_answer_text(answer_key))
    elif isinstance(answer_key, list):
        values.update(normalize_answer_text(item) for item in answer_key if item)
    for variant in question.accepted_variants:
        normalized = normalize_answer_text(variant)
        if normalized:
            values.add(normalized)
    return {item for item in values if item}


def _choice_token(value: str) -> str:
    token = value.split()[0] if value.split() else value
    if len(token) == 1 and token.isalpha():
        return token
    return value


def _normalize_submitted(submitted: Any) -> list[str]:
    if submitted is None:
        return []
    if isinstance(submitted, str):
        normalized = normalize_answer_text(submitted)
        return [normalized] if normalized else []
    if isinstance(submitted, list):
        values = [normalize_answer_text(str(item)) for item in submitted]
        return [item for item in values if item]
    normalized = normalize_answer_text(str(submitted))
    return [normalized] if normalized else []
