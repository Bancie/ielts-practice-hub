from __future__ import annotations

from decimal import Decimal

import pytest

from helpers import listening_document
from ielts_api.grading.listening import (
    grade_listening_attempt,
    listening_band,
)
from ielts_api.grading.reading import scale_raw_score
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
        (32, Decimal("7.5")),
        (31, Decimal("7.0")),
        (30, Decimal("7.0")),
        (29, Decimal("6.5")),
        (26, Decimal("6.5")),
        (25, Decimal("6.0")),
        (23, Decimal("6.0")),
        (22, Decimal("5.5")),
        (18, Decimal("5.5")),
        (17, Decimal("5.0")),
        (16, Decimal("5.0")),
        (15, Decimal("4.5")),
        (13, Decimal("4.5")),
        (12, Decimal("4.0")),
        (11, Decimal("4.0")),
        (10, Decimal("3.5")),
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
def test_listening_band_boundaries(raw_score: int, band: Decimal) -> None:
    assert listening_band(raw_score) == band


def test_listening_band_rejects_out_of_range_scores() -> None:
    with pytest.raises(ValueError, match="between 0 and 40"):
        listening_band(-1)
    with pytest.raises(ValueError, match="between 0 and 40"):
        listening_band(41)


def test_case_and_whitespace_are_normalized() -> None:
    document = validate_test_document(listening_document())
    result = grade_listening_attempt(
        document,
        {
            "1": "  TAYLOR ",
            "2": "b",
            "3": "c",
            "4": "Recycled   Glass",
        },
    )
    assert result.correct_count == 4
    assert result.raw_score == 40
    assert result.band_score == Decimal("9.0")


def test_accepted_variants_are_honored() -> None:
    document = validate_test_document(listening_document())
    result = grade_listening_attempt(
        document,
        {
            "1": "taylor",
            "2": "B",
            "3": "C",
            "4": "recycled glass",
        },
    )
    assert result.correct_count == 4
    assert all(item.correct for item in result.questions)


def test_wrong_and_blank_answers_score_zero() -> None:
    document = validate_test_document(listening_document())
    result = grade_listening_attempt(document, {"1": "Smith", "2": "", "3": None})
    assert result.correct_count == 0
    assert result.raw_score == 0
    assert result.band_score == Decimal("0.0")


def test_forty_question_raw_score_is_correct_count() -> None:
    document = validate_test_document(
        listening_document(question_count=40, slug="listening-40")
    )
    answers = {str(number): "B" for number in range(1, 31)}
    result = grade_listening_attempt(document, answers)
    assert result.total_questions == 40
    assert result.correct_count == 30
    assert result.raw_score == 30
    assert result.band_score == Decimal("7.0")


def test_short_tests_scale_raw_score_to_forty() -> None:
    assert scale_raw_score(correct_count=4, total_questions=4) == 40
    assert scale_raw_score(correct_count=2, total_questions=4) == 20
    assert scale_raw_score(correct_count=30, total_questions=40) == 30


def test_list_answer_keys_are_order_independent() -> None:
    payload = listening_document()
    question = payload["listening"]["parts"][1]["question_groups"][0]["questions"][0]
    question["answer_key"] = ["A", "C"]
    question["accepted_variants"] = []
    question["options"] = ["A harbour", "B station", "C park"]
    payload["listening"]["parts"][1]["question_groups"][0]["instruction"] = (
        "Choose TWO letters, A-C."
    )
    document = validate_test_document(payload)
    matched = grade_listening_attempt(
        document,
        {"1": "Taylor", "2": ["c", "A"], "3": "C", "4": "recycled glass"},
    )
    missed = grade_listening_attempt(
        document,
        {"1": "Taylor", "2": ["A"], "3": "C", "4": "recycled glass"},
    )
    assert matched.questions[1].correct is True
    assert missed.questions[1].correct is False


def test_multiple_choice_accepts_letter_or_option_text() -> None:
    document = validate_test_document(listening_document())
    letter = grade_listening_attempt(
        document,
        {"1": "Taylor", "2": "B", "3": "C", "4": "recycled glass"},
    )
    option_text = grade_listening_attempt(
        document,
        {"1": "Taylor", "2": "B the station", "3": "C observation", "4": "recycled glass"},
    )
    assert letter.questions[1].correct is True
    assert option_text.questions[1].correct is True
    assert option_text.questions[2].correct is True


def test_word_limit_rejects_overlong_answers() -> None:
    document = validate_test_document(listening_document())
    result = grade_listening_attempt(
        document,
        {"1": "Taylor", "2": "B", "3": "C", "4": "the recycled glass"},
    )
    question_four = next(item for item in result.questions if item.number == 4)
    assert question_four.correct is False


def test_reading_document_cannot_be_listening_graded() -> None:
    from helpers import reading_document

    document = validate_test_document(reading_document())
    with pytest.raises(ValueError, match="listening"):
        grade_listening_attempt(document, {})
