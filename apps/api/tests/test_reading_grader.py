from __future__ import annotations

from decimal import Decimal

import pytest

from helpers import reading_document
from ielts_api.grading.reading import (
    academic_reading_band,
    grade_reading_attempt,
    scale_raw_score,
)
from ielts_api.schema.validator import validate_test_document


@pytest.mark.parametrize(
    ("raw_score", "band"),
    [
        (40, Decimal("9.0")),
        (39, Decimal("9.0")),
        (38, Decimal("8.5")),
        (37, Decimal("8.5")),
        (36, Decimal("8.0")),
        (35, Decimal("8.0")),
        (34, Decimal("7.5")),
        (33, Decimal("7.5")),
        (32, Decimal("7.0")),
        (30, Decimal("7.0")),
        (29, Decimal("6.5")),
        (27, Decimal("6.5")),
        (26, Decimal("6.0")),
        (23, Decimal("6.0")),
        (22, Decimal("5.5")),
        (19, Decimal("5.5")),
        (18, Decimal("5.0")),
        (15, Decimal("5.0")),
        (14, Decimal("4.5")),
        (13, Decimal("4.5")),
        (12, Decimal("4.0")),
        (10, Decimal("4.0")),
        (9, Decimal("3.5")),
        (8, Decimal("3.5")),
        (7, Decimal("3.0")),
        (6, Decimal("3.0")),
        (5, Decimal("2.5")),
        (4, Decimal("2.5")),
        (3, Decimal("2.0")),
        (2, Decimal("1.5")),
        (1, Decimal("1.0")),
        (0, Decimal("0.0")),
    ],
)
def test_academic_reading_band_boundaries(raw_score: int, band: Decimal) -> None:
    assert academic_reading_band(raw_score) == band


def test_band_just_below_each_threshold() -> None:
    assert academic_reading_band(38) == Decimal("8.5")
    assert academic_reading_band(36) == Decimal("8.0")
    assert academic_reading_band(34) == Decimal("7.5")
    assert academic_reading_band(32) == Decimal("7.0")
    assert academic_reading_band(29) == Decimal("6.5")
    assert academic_reading_band(26) == Decimal("6.0")
    assert academic_reading_band(22) == Decimal("5.5")
    assert academic_reading_band(18) == Decimal("5.0")
    assert academic_reading_band(14) == Decimal("4.5")
    assert academic_reading_band(12) == Decimal("4.0")


def test_case_and_whitespace_are_normalized() -> None:
    document = validate_test_document(reading_document())
    result = grade_reading_attempt(
        document,
        {
            "1": "  true ",
            "2": "III",
            "3": "Water    Temperature",
        },
    )
    assert result.correct_count == 3
    assert result.raw_score == 40
    assert result.band_score == Decimal("9.0")


def test_accepted_variants_are_honored() -> None:
    document = validate_test_document(reading_document())
    result = grade_reading_attempt(
        document,
        {
            "1": "T",
            "2": "III",
            "3": "Water Temperature",
        },
    )
    assert result.correct_count == 3
    assert all(item.correct for item in result.questions)


def test_wrong_and_blank_answers_score_zero() -> None:
    document = validate_test_document(reading_document())
    result = grade_reading_attempt(document, {"1": "FALSE", "2": "", "3": None})
    assert result.correct_count == 0
    assert result.raw_score == 0
    assert result.band_score == Decimal("0.0")


def test_forty_question_raw_score_is_correct_count() -> None:
    document = validate_test_document(reading_document(question_count=40, slug="reading-40"))
    answers = {str(number): "TRUE" for number in range(1, 31)}
    result = grade_reading_attempt(document, answers)
    assert result.total_questions == 40
    assert result.correct_count == 30
    assert result.raw_score == 30
    assert result.band_score == Decimal("7.0")


def test_short_tests_scale_raw_score_to_forty() -> None:
    assert scale_raw_score(correct_count=3, total_questions=3) == 40
    assert scale_raw_score(correct_count=2, total_questions=3) == 27
    assert scale_raw_score(correct_count=30, total_questions=40) == 30


def test_list_answer_keys_are_order_independent() -> None:
    payload = reading_document()
    payload["reading"]["passages"][0]["question_groups"][0]["questions"][0]["answer_key"] = [
        "A",
        "C",
    ]
    question = payload["reading"]["passages"][0]["question_groups"][0]["questions"][0]
    question["accepted_variants"] = []
    payload["reading"]["passages"][0]["question_groups"][0]["type"] = "multiple_choice"
    question["options"] = ["A", "B", "C"]
    document = validate_test_document(payload)
    matched = grade_reading_attempt(
        document,
        {"1": ["c", "A"], "2": "iii", "3": "water temperature"},
    )
    missed = grade_reading_attempt(document, {"1": ["A"], "2": "iii", "3": "water temperature"})
    assert matched.questions[0].correct is True
    assert missed.questions[0].correct is False


def test_word_limit_rejects_overlong_answers() -> None:
    document = validate_test_document(reading_document())
    result = grade_reading_attempt(
        document,
        {"1": "TRUE", "2": "iii", "3": "the water temperature"},
    )
    question_three = next(item for item in result.questions if item.number == 3)
    assert question_three.correct is False
