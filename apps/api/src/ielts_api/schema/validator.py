from __future__ import annotations

from typing import Any

from pydantic import ValidationError

from ielts_api.schema.enums import (
    LISTENING_QUESTION_TYPES,
    READING_QUESTION_TYPES,
    ListeningQuestionType,
    ReadingQuestionType,
    Skill,
)
from ielts_api.schema.models import Question, TestDocument


class SchemaValidationError(ValueError):
    """Raised when a test document fails schema or IELTS structure checks."""


def normalize_answer_text(value: str) -> str:
    return " ".join(value.split()).casefold()


def validate_test_document(payload: Any) -> TestDocument:
    if not isinstance(payload, dict):
        raise SchemaValidationError("Test document must be a JSON object")

    _reject_unknown_question_types(payload)

    try:
        document = TestDocument.model_validate(payload)
    except ValidationError as exc:
        raise SchemaValidationError(_format_validation_error(exc)) from exc

    _validate_skill_payload(document)
    _validate_listening_structure(document)
    _validate_listening_groups(document)
    _validate_reading_structure(document)
    _validate_reading_groups(document)
    _validate_question_rules(document)
    return _normalize_document(document)


def _reject_unknown_question_types(payload: dict[str, Any]) -> None:
    skill = None
    meta = payload.get("meta")
    if isinstance(meta, dict):
        skill = meta.get("skill")

    if skill == Skill.LISTENING:
        _check_group_types(
            _listening_groups(payload),
            allowed=set(LISTENING_QUESTION_TYPES),
            skill="listening",
        )
    elif skill == Skill.READING:
        _check_group_types(
            _reading_groups(payload),
            allowed=set(READING_QUESTION_TYPES),
            skill="reading",
        )


def _listening_groups(payload: dict[str, Any]) -> list[Any]:
    listening = payload.get("listening")
    if not isinstance(listening, dict):
        return []
    groups: list[Any] = []
    for part in listening.get("parts") or []:
        if isinstance(part, dict):
            groups.extend(part.get("question_groups") or [])
    return groups


def _reading_groups(payload: dict[str, Any]) -> list[Any]:
    reading = payload.get("reading")
    if not isinstance(reading, dict):
        return []
    groups: list[Any] = []
    for passage in reading.get("passages") or []:
        if isinstance(passage, dict):
            groups.extend(passage.get("question_groups") or [])
    return groups


def _check_group_types(groups: list[Any], *, allowed: set[str], skill: str) -> None:
    for group in groups:
        if not isinstance(group, dict) or "type" not in group:
            continue
        question_type = group["type"]
        if question_type not in allowed:
            allowed_list = ", ".join(sorted(allowed))
            raise SchemaValidationError(
                f"Unknown question type {question_type!r} for {skill}. "
                f"Allowed question types: {allowed_list}"
            )


def _validate_skill_payload(document: TestDocument) -> None:
    skill = document.meta.skill
    payloads = {
        Skill.LISTENING: document.listening,
        Skill.READING: document.reading,
        Skill.WRITING: document.writing,
        Skill.SPEAKING: document.speaking,
    }
    if payloads[skill] is None:
        raise SchemaValidationError(
            f"Skill {skill.value!r} requires a matching {skill.value} payload"
        )

    extras = [
        name.value
        for name, payload in payloads.items()
        if name != skill and payload is not None
    ]
    if extras:
        raise SchemaValidationError(
            f"Skill {skill.value!r} cannot include payloads for: {', '.join(extras)}"
        )


def _validate_listening_structure(document: TestDocument) -> None:
    if document.listening is None:
        return
    parts = document.listening.parts
    if len(parts) != 4:
        raise SchemaValidationError("Listening tests must contain exactly 4 parts")
    part_numbers = [part.part_number for part in parts]
    if part_numbers != [1, 2, 3, 4]:
        raise SchemaValidationError("Listening part_number values must be 1, 2, 3, 4 in order")


def _validate_reading_structure(document: TestDocument) -> None:
    if document.reading is None:
        return
    passages = document.reading.passages
    if len(passages) != 3:
        raise SchemaValidationError("Reading tests must contain exactly 3 passages")
    passage_numbers = [passage.passage_number for passage in passages]
    if passage_numbers != [1, 2, 3]:
        raise SchemaValidationError(
            "Reading passage_number values must be 1, 2, 3 in order"
        )


def _validate_listening_groups(document: TestDocument) -> None:
    if document.listening is None:
        return
    for part in document.listening.parts:
        for group in part.question_groups:
            if (
                group.type == ListeningQuestionType.PLAN_MAP_DIAGRAM_LABELLING
                and not group.image_url
            ):
                raise SchemaValidationError(
                    "plan_map_diagram_labelling groups require image_url"
                )


def _validate_reading_groups(document: TestDocument) -> None:
    if document.reading is None:
        return
    for passage in document.reading.passages:
        for group in passage.question_groups:
            if (
                group.type == ReadingQuestionType.DIAGRAM_LABEL_COMPLETION
                and not group.image_url
            ):
                raise SchemaValidationError(
                    "diagram_label_completion groups require image_url"
                )


def _validate_question_rules(document: TestDocument) -> None:
    questions = list(_iter_questions(document))
    if document.meta.skill in {Skill.LISTENING, Skill.READING} and not questions:
        raise SchemaValidationError(
            f"{document.meta.skill.value} tests must include numbered questions"
        )

    numbers = [question.number for question in questions]
    expected = list(range(1, len(numbers) + 1))
    if numbers != expected:
        mismatch_at = next(
            (
                index
                for index, (got, want) in enumerate(zip(numbers, expected, strict=False))
                if got != want
            ),
            min(len(numbers), len(expected)),
        )
        got = numbers[mismatch_at] if mismatch_at < len(numbers) else "missing"
        want = expected[mismatch_at] if mismatch_at < len(expected) else len(numbers)
        raise SchemaValidationError(
            "Question numbering is not contiguous: "
            f"expected {want}, got {got}"
        )

    if document.meta.skill in {Skill.LISTENING, Skill.READING}:
        for question in questions:
            if _answer_key_missing(question.answer_key):
                raise SchemaValidationError(
                    f"Question {question.number} is missing an answer_key"
                )


def _iter_questions(document: TestDocument) -> list[Question]:
    questions: list[Question] = []
    if document.listening is not None:
        for part in document.listening.parts:
            for group in part.question_groups:
                questions.extend(group.questions)
    if document.reading is not None:
        for passage in document.reading.passages:
            for group in passage.question_groups:
                questions.extend(group.questions)
    return questions


def _answer_key_missing(answer_key: str | list[str] | None) -> bool:
    if answer_key is None:
        return True
    if isinstance(answer_key, str):
        return normalize_answer_text(answer_key) == ""
    return len(answer_key) == 0 or all(normalize_answer_text(item) == "" for item in answer_key)


def _normalize_document(document: TestDocument) -> TestDocument:
    data = document.model_dump()
    if data.get("listening"):
        for part in data["listening"]["parts"]:
            _normalize_groups(part["question_groups"])
    if data.get("reading"):
        for passage in data["reading"]["passages"]:
            _normalize_groups(passage["question_groups"])
    return TestDocument.model_validate(data)


def _normalize_groups(groups: list[dict[str, Any]]) -> None:
    for group in groups:
        for question in group["questions"]:
            question["answer_key"] = _normalize_answer_key(question.get("answer_key"))
            question["accepted_variants"] = _normalize_variants(
                question.get("accepted_variants") or []
            )


def _normalize_answer_key(answer_key: str | list[str] | None) -> str | list[str] | None:
    if answer_key is None:
        return None
    if isinstance(answer_key, str):
        return normalize_answer_text(answer_key)
    normalized: list[str] = []
    for item in answer_key:
        value = normalize_answer_text(item)
        if value and value not in normalized:
            normalized.append(value)
    return normalized


def _normalize_variants(variants: list[str]) -> list[str]:
    normalized: list[str] = []
    for item in variants:
        value = normalize_answer_text(item)
        if value and value not in normalized:
            normalized.append(value)
    return normalized


def _format_validation_error(exc: ValidationError) -> str:
    parts: list[str] = []
    for error in exc.errors():
        location = ".".join(str(item) for item in error["loc"]) or "document"
        message = error["msg"]
        invalid = error.get("input")
        parts.append(f"{location}: {message} (input={invalid!r})")
    return "; ".join(parts)


__all__ = [
    "SchemaValidationError",
    "normalize_answer_text",
    "validate_test_document",
]
