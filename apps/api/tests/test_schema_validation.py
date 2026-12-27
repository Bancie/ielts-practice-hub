from __future__ import annotations

from copy import deepcopy
from typing import Any

import pytest

from conftest import load_fixture
from ielts_api.schema.enums import LISTENING_QUESTION_TYPES, READING_QUESTION_TYPES
from ielts_api.schema.validator import (
    SchemaValidationError,
    collect_validation_issues,
    validate_test_document,
)


def test_official_listening_types_are_enumerated() -> None:
    assert LISTENING_QUESTION_TYPES == (
        "multiple_choice",
        "matching",
        "plan_map_diagram_labelling",
        "form_note_table_flowchart_completion",
        "sentence_completion",
        "short_answer",
    )


def test_official_reading_types_are_enumerated() -> None:
    assert READING_QUESTION_TYPES == (
        "multiple_choice",
        "identifying_information",
        "identifying_writer_views",
        "matching_information",
        "matching_headings",
        "matching_features",
        "matching_sentence_endings",
        "sentence_completion",
        "summary_note_table_flowchart_completion",
        "diagram_label_completion",
        "short_answer",
    )


@pytest.mark.parametrize(
    "fixture_name",
    [
        "listening_valid.json",
        "reading_valid.json",
        "writing_valid.json",
        "speaking_valid.json",
    ],
)
def test_valid_skill_fixtures_pass(fixture_name: str) -> None:
    document = validate_test_document(load_fixture(fixture_name))
    assert document.meta.skill.value == fixture_name.split("_", maxsplit=1)[0]
    assert document.schema_version == "v1"


def test_listening_fixture_keeps_audio_metadata(listening_valid: dict[str, Any]) -> None:
    document = validate_test_document(listening_valid)
    assert document.listening is not None
    assert len(document.listening.parts) == 4
    audio = document.listening.parts[0].audio
    assert audio.url.endswith("listening-part-1.mp3")
    assert audio.duration_sec == 320
    assert audio.mime_type == "audio/mpeg"


def test_speaking_fixture_keeps_cue_card_and_recording(
    speaking_valid: dict[str, Any],
) -> None:
    document = validate_test_document(speaking_valid)
    assert document.speaking is not None
    assert document.speaking.part2.prep_sec == 60
    assert document.speaking.part2.speak_sec == 120
    assert document.speaking.part2.bullets
    assert document.speaking.recording is not None
    assert document.speaking.recording.storage_key == "speaking/synthetic-speaking-001.webm"


def test_writing_fixture_keeps_task_word_minimums(writing_valid: dict[str, Any]) -> None:
    document = validate_test_document(writing_valid)
    assert document.writing is not None
    assert document.writing.task1.min_words == 150
    assert document.writing.task2.min_words == 250
    assert document.writing.task1.chart_type.value == "bar_chart"
    assert document.writing.task2.essay_type.value == "opinion"


def test_accepted_variants_are_normalized(listening_valid: dict[str, Any]) -> None:
    document = validate_test_document(listening_valid)
    assert document.listening is not None
    question = document.listening.parts[0].question_groups[0].questions[0]
    assert question.answer_key == "taylor"
    assert question.accepted_variants == ["taylor"]


def test_missing_answer_key_is_rejected() -> None:
    with pytest.raises(SchemaValidationError, match="answer_key") as exc_info:
        validate_test_document(load_fixture("listening_missing_answer_key.json"))
    assert "question 1" in str(exc_info.value).lower()


def test_broken_numbering_is_rejected() -> None:
    with pytest.raises(SchemaValidationError, match="contiguous") as exc_info:
        validate_test_document(load_fixture("reading_broken_numbering.json"))
    message = str(exc_info.value).lower()
    assert "expected 2" in message
    assert "got 3" in message


def test_unknown_question_type_is_rejected() -> None:
    with pytest.raises(SchemaValidationError, match="question type") as exc_info:
        validate_test_document(load_fixture("listening_unknown_type.json"))
    assert "telepathy" in str(exc_info.value)


def test_reading_type_is_rejected_on_listening_test(
    listening_valid: dict[str, Any],
) -> None:
    payload = deepcopy(listening_valid)
    payload["listening"]["parts"][0]["question_groups"][0]["type"] = "matching_headings"
    with pytest.raises(SchemaValidationError, match="question type"):
        validate_test_document(payload)


def test_skill_payload_must_match_meta_skill(listening_valid: dict[str, Any]) -> None:
    payload = deepcopy(listening_valid)
    payload["meta"]["skill"] = "reading"
    with pytest.raises(SchemaValidationError, match="Skill"):
        validate_test_document(payload)


def test_extra_fields_are_rejected(writing_valid: dict[str, Any]) -> None:
    payload = deepcopy(writing_valid)
    payload["unexpected"] = True
    with pytest.raises(SchemaValidationError, match="unexpected"):
        validate_test_document(payload)


def test_listening_requires_four_parts(listening_valid: dict[str, Any]) -> None:
    payload = deepcopy(listening_valid)
    payload["listening"]["parts"] = payload["listening"]["parts"][:3]
    with pytest.raises(SchemaValidationError, match="4 parts"):
        validate_test_document(payload)


def test_reading_requires_three_passages(reading_valid: dict[str, Any]) -> None:
    payload = deepcopy(reading_valid)
    payload["reading"]["passages"] = payload["reading"]["passages"][:2]
    with pytest.raises(SchemaValidationError, match="3 passages"):
        validate_test_document(payload)


def test_plan_map_diagram_labelling_requires_image_url(
    listening_valid: dict[str, Any],
) -> None:
    payload = deepcopy(listening_valid)
    group = payload["listening"]["parts"][1]["question_groups"][0]
    group["type"] = "plan_map_diagram_labelling"
    group["instruction"] = "Label the map. Write the correct letter, A-H."
    with pytest.raises(SchemaValidationError, match="image_url"):
        validate_test_document(payload)

    group["image_url"] = "/sample-maps/harbour-plan.svg"
    document = validate_test_document(payload)
    assert document.listening is not None
    labelled = document.listening.parts[1].question_groups[0]
    assert labelled.image_url == "/sample-maps/harbour-plan.svg"


def test_diagram_label_completion_requires_image_url(
    reading_valid: dict[str, Any],
) -> None:
    payload = deepcopy(reading_valid)
    group = payload["reading"]["passages"][2]["question_groups"][0]
    group["type"] = "diagram_label_completion"
    group["instruction"] = "Label the diagram. Write NO MORE THAN TWO WORDS."
    group["word_limit"] = 2
    with pytest.raises(SchemaValidationError, match="image_url"):
        validate_test_document(payload)

    group["image_url"] = "/sample-diagrams/reef-station.svg"
    document = validate_test_document(payload)
    assert document.reading is not None
    diagram = document.reading.passages[2].question_groups[0]
    assert diagram.image_url == "/sample-diagrams/reef-station.svg"


def test_duplicate_question_numbers_are_rejected(
    listening_valid: dict[str, Any],
) -> None:
    payload = deepcopy(listening_valid)
    payload["listening"]["parts"][1]["question_groups"][0]["questions"][0]["number"] = 1
    with pytest.raises(SchemaValidationError, match="contiguous"):
        validate_test_document(payload)


def test_collect_validation_issues_reports_fields() -> None:
    payload = load_fixture("reading_broken_numbering.json")
    issues = collect_validation_issues(payload)
    assert issues
    assert any(issue.field.endswith(".number") for issue in issues)
    assert any("contiguous" in issue.message for issue in issues)


def test_collect_validation_issues_accepts_valid_reading(
    reading_valid: dict[str, Any],
) -> None:
    assert collect_validation_issues(reading_valid) == []
