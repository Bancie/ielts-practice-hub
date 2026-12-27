from __future__ import annotations

from dataclasses import dataclass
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


@dataclass(frozen=True)
class ValidationIssue:
    """One field-level problem in a test document."""

    field: str
    message: str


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


def collect_validation_issues(payload: Any) -> list[ValidationIssue]:
    """Return every schema and IELTS structure issue without raising."""
    if not isinstance(payload, dict):
        return [ValidationIssue(field="document", message="Test document must be a JSON object")]

    issues = _unknown_question_type_issues(payload)

    try:
        document = TestDocument.model_validate(payload)
    except ValidationError as exc:
        issues.extend(_pydantic_issues(exc))
        issues.extend(_raw_structure_issues(payload))
        return _dedupe_issues(issues)

    issues.extend(_skill_payload_issues(document))
    issues.extend(_listening_structure_issues(document))
    issues.extend(_listening_group_issues(document))
    issues.extend(_reading_structure_issues(document))
    issues.extend(_reading_group_issues(document))
    issues.extend(_question_rule_issues(document))
    return _dedupe_issues(issues)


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


def _pydantic_issues(exc: ValidationError) -> list[ValidationIssue]:
    issues: list[ValidationIssue] = []
    for error in exc.errors():
        location = ".".join(str(item) for item in error["loc"]) or "document"
        issues.append(ValidationIssue(field=location, message=error["msg"]))
    return issues


def _unknown_question_type_issues(payload: dict[str, Any]) -> list[ValidationIssue]:
    skill = None
    meta = payload.get("meta")
    if isinstance(meta, dict):
        skill = meta.get("skill")

    issues: list[ValidationIssue] = []
    if skill == Skill.LISTENING:
        issues.extend(
            _group_type_issues(
                payload,
                skill="listening",
                container_key="listening",
                section_key="parts",
                allowed=set(LISTENING_QUESTION_TYPES),
            )
        )
    elif skill == Skill.READING:
        issues.extend(
            _group_type_issues(
                payload,
                skill="reading",
                container_key="reading",
                section_key="passages",
                allowed=set(READING_QUESTION_TYPES),
            )
        )
    return issues


def _group_type_issues(
    payload: dict[str, Any],
    *,
    skill: str,
    container_key: str,
    section_key: str,
    allowed: set[str],
) -> list[ValidationIssue]:
    container = payload.get(container_key)
    if not isinstance(container, dict):
        return []
    issues: list[ValidationIssue] = []
    allowed_list = ", ".join(sorted(allowed))
    for section_index, section in enumerate(container.get(section_key) or []):
        if not isinstance(section, dict):
            continue
        for group_index, group in enumerate(section.get("question_groups") or []):
            if not isinstance(group, dict) or "type" not in group:
                continue
            question_type = group["type"]
            if question_type not in allowed:
                issues.append(
                    ValidationIssue(
                        field=(
                            f"{container_key}.{section_key}.{section_index}"
                            f".question_groups.{group_index}.type"
                        ),
                        message=(
                            f"Unknown question type {question_type!r} for {skill}. "
                            f"Allowed question types: {allowed_list}"
                        ),
                    )
                )
    return issues


def _skill_payload_issues(document: TestDocument) -> list[ValidationIssue]:
    skill = document.meta.skill
    payloads = {
        Skill.LISTENING: document.listening,
        Skill.READING: document.reading,
        Skill.WRITING: document.writing,
        Skill.SPEAKING: document.speaking,
    }
    issues: list[ValidationIssue] = []
    if payloads[skill] is None:
        issues.append(
            ValidationIssue(
                field=skill.value,
                message=f"Skill {skill.value!r} requires a matching {skill.value} payload",
            )
        )
    extras = [
        name.value
        for name, payload in payloads.items()
        if name != skill and payload is not None
    ]
    for extra in extras:
        issues.append(
            ValidationIssue(
                field=extra,
                message=f"Skill {skill.value!r} cannot include payloads for: {extra}",
            )
        )
    return issues


def _listening_structure_issues(document: TestDocument) -> list[ValidationIssue]:
    if document.listening is None:
        return []
    issues: list[ValidationIssue] = []
    parts = document.listening.parts
    if len(parts) != 4:
        issues.append(
            ValidationIssue(
                field="listening.parts",
                message="Listening tests must contain exactly 4 parts",
            )
        )
    part_numbers = [part.part_number for part in parts]
    if parts and part_numbers != [1, 2, 3, 4][: len(parts)]:
        issues.append(
            ValidationIssue(
                field="listening.parts",
                message="Listening part_number values must be 1, 2, 3, 4 in order",
            )
        )
    return issues


def _reading_structure_issues(document: TestDocument) -> list[ValidationIssue]:
    if document.reading is None:
        return []
    issues: list[ValidationIssue] = []
    passages = document.reading.passages
    if len(passages) != 3:
        issues.append(
            ValidationIssue(
                field="reading.passages",
                message="Reading tests must contain exactly 3 passages",
            )
        )
    passage_numbers = [passage.passage_number for passage in passages]
    if passages and passage_numbers != [1, 2, 3][: len(passages)]:
        issues.append(
            ValidationIssue(
                field="reading.passages",
                message="Reading passage_number values must be 1, 2, 3 in order",
            )
        )
    return issues


def _listening_group_issues(document: TestDocument) -> list[ValidationIssue]:
    if document.listening is None:
        return []
    issues: list[ValidationIssue] = []
    for part_index, part in enumerate(document.listening.parts):
        for group_index, group in enumerate(part.question_groups):
            if (
                group.type == ListeningQuestionType.PLAN_MAP_DIAGRAM_LABELLING
                and not group.image_url
            ):
                issues.append(
                    ValidationIssue(
                        field=(
                            f"listening.parts.{part_index}"
                            f".question_groups.{group_index}.image_url"
                        ),
                        message="plan_map_diagram_labelling groups require image_url",
                    )
                )
    return issues


def _reading_group_issues(document: TestDocument) -> list[ValidationIssue]:
    if document.reading is None:
        return []
    issues: list[ValidationIssue] = []
    for passage_index, passage in enumerate(document.reading.passages):
        for group_index, group in enumerate(passage.question_groups):
            if (
                group.type == ReadingQuestionType.DIAGRAM_LABEL_COMPLETION
                and not group.image_url
            ):
                issues.append(
                    ValidationIssue(
                        field=(
                            f"reading.passages.{passage_index}"
                            f".question_groups.{group_index}.image_url"
                        ),
                        message="diagram_label_completion groups require image_url",
                    )
                )
    return issues


def _question_rule_issues(document: TestDocument) -> list[ValidationIssue]:
    located = list(_iter_located_questions(document))
    issues: list[ValidationIssue] = []
    if document.meta.skill in {Skill.LISTENING, Skill.READING} and not located:
        skill_field = (
            "listening.parts"
            if document.meta.skill == Skill.LISTENING
            else "reading.passages"
        )
        issues.append(
            ValidationIssue(
                field=skill_field,
                message=f"{document.meta.skill.value} tests must include numbered questions",
            )
        )
        return issues

    numbers = [question.number for _, question in located]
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
        field = located[mismatch_at][0] + ".number" if mismatch_at < len(located) else "document"
        issues.append(
            ValidationIssue(
                field=field,
                message=(
                    "Question numbering is not contiguous: "
                    f"expected {want}, got {got}"
                ),
            )
        )

    if document.meta.skill in {Skill.LISTENING, Skill.READING}:
        for field, question in located:
            if _answer_key_missing(question.answer_key):
                issues.append(
                    ValidationIssue(
                        field=f"{field}.answer_key",
                        message=f"Question {question.number} is missing an answer_key",
                    )
                )
    return issues


def _iter_located_questions(document: TestDocument) -> list[tuple[str, Question]]:
    located: list[tuple[str, Question]] = []
    if document.listening is not None:
        for part_index, part in enumerate(document.listening.parts):
            for group_index, group in enumerate(part.question_groups):
                for question_index, question in enumerate(group.questions):
                    located.append(
                        (
                            "listening.parts."
                            f"{part_index}.question_groups.{group_index}"
                            f".questions.{question_index}",
                            question,
                        )
                    )
    if document.reading is not None:
        for passage_index, passage in enumerate(document.reading.passages):
            for group_index, group in enumerate(passage.question_groups):
                for question_index, question in enumerate(group.questions):
                    located.append(
                        (
                            "reading.passages."
                            f"{passage_index}.question_groups.{group_index}"
                            f".questions.{question_index}",
                            question,
                        )
                    )
    return located


def _raw_structure_issues(payload: dict[str, Any]) -> list[ValidationIssue]:
    """Collect IELTS structure problems from a document that failed Pydantic parsing."""
    issues: list[ValidationIssue] = []
    meta = payload.get("meta")
    skill = meta.get("skill") if isinstance(meta, dict) else None

    if skill == Skill.READING:
        reading = payload.get("reading")
        passages = reading.get("passages") if isinstance(reading, dict) else None
        if isinstance(passages, list) and len(passages) != 3:
            issues.append(
                ValidationIssue(
                    field="reading.passages",
                    message="Reading tests must contain exactly 3 passages",
                )
            )
        issues.extend(_raw_question_issues(payload, skill="reading"))
    elif skill == Skill.LISTENING:
        listening = payload.get("listening")
        parts = listening.get("parts") if isinstance(listening, dict) else None
        if isinstance(parts, list) and len(parts) != 4:
            issues.append(
                ValidationIssue(
                    field="listening.parts",
                    message="Listening tests must contain exactly 4 parts",
                )
            )
        issues.extend(_raw_question_issues(payload, skill="listening"))
    return issues


def _raw_question_issues(payload: dict[str, Any], *, skill: str) -> list[ValidationIssue]:
    located: list[tuple[str, dict[str, Any]]] = []
    if skill == "listening":
        listening = payload.get("listening")
        sections = listening.get("parts") if isinstance(listening, dict) else None
        section_key = "parts"
        container_key = "listening"
    else:
        reading = payload.get("reading")
        sections = reading.get("passages") if isinstance(reading, dict) else None
        section_key = "passages"
        container_key = "reading"
    if not isinstance(sections, list):
        return []
    for section_index, section in enumerate(sections):
        if not isinstance(section, dict):
            continue
        for group_index, group in enumerate(section.get("question_groups") or []):
            if not isinstance(group, dict):
                continue
            for question_index, question in enumerate(group.get("questions") or []):
                if isinstance(question, dict):
                    located.append(
                        (
                            f"{container_key}.{section_key}.{section_index}"
                            f".question_groups.{group_index}.questions.{question_index}",
                            question,
                        )
                    )

    issues: list[ValidationIssue] = []
    numbers: list[int] = []
    for _, question in located:
        number = question.get("number")
        if isinstance(number, int):
            numbers.append(number)
        else:
            return issues
    expected = list(range(1, len(numbers) + 1))
    if numbers and numbers != expected:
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
        field = located[mismatch_at][0] + ".number" if mismatch_at < len(located) else "document"
        issues.append(
            ValidationIssue(
                field=field,
                message=(
                    "Question numbering is not contiguous: "
                    f"expected {want}, got {got}"
                ),
            )
        )
    for field, question in located:
        answer_key = question.get("answer_key")
        missing = True
        if isinstance(answer_key, str):
            missing = _answer_key_missing(answer_key)
        elif isinstance(answer_key, list) and all(isinstance(item, str) for item in answer_key):
            missing = _answer_key_missing(answer_key)
        elif answer_key is None:
            missing = True
        else:
            missing = False
        if missing:
            number = question.get("number")
            issues.append(
                ValidationIssue(
                    field=f"{field}.answer_key",
                    message=f"Question {number} is missing an answer_key",
                )
            )
    return issues


def _dedupe_issues(issues: list[ValidationIssue]) -> list[ValidationIssue]:
    seen: set[tuple[str, str]] = set()
    unique: list[ValidationIssue] = []
    for issue in issues:
        key = (issue.field, issue.message)
        if key in seen:
            continue
        seen.add(key)
        unique.append(issue)
    return unique


__all__ = [
    "SchemaValidationError",
    "ValidationIssue",
    "collect_validation_issues",
    "normalize_answer_text",
    "validate_test_document",
]
