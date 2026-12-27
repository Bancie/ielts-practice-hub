from __future__ import annotations

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ielts_api.db.enums import TestStatus
from ielts_api.db.models import Test
from ielts_api.schema.validator import validate_test_document
from ielts_api.seed import (
    PUBLIC_LISTENING_SAMPLE_SLUG,
    PUBLIC_SAMPLE_SLUG,
    PUBLIC_SPEAKING_SAMPLE_SLUG,
    PUBLIC_WRITING_SAMPLE_SLUG,
    load_public_listening_sample_payload,
    load_public_sample_payload,
    load_public_speaking_sample_payload,
    load_public_writing_sample_payload,
    seed_public_listening_sample,
    seed_public_sample,
    seed_public_samples,
    seed_public_speaking_sample,
    seed_public_writing_sample,
)


def test_public_sample_payload_is_valid_synthetic_reading() -> None:
    payload = load_public_sample_payload()
    document = validate_test_document(payload)

    assert document.meta.id == PUBLIC_SAMPLE_SLUG
    assert document.meta.source == "synthetic"
    assert document.meta.skill.value == "reading"
    assert "cambridge" not in document.meta.title.casefold()


def test_public_listening_sample_payload_is_valid_synthetic_listening() -> None:
    payload = load_public_listening_sample_payload()
    document = validate_test_document(payload)

    assert document.meta.id == PUBLIC_LISTENING_SAMPLE_SLUG
    assert document.meta.source == "synthetic"
    assert document.meta.skill.value == "listening"
    assert "cambridge" not in document.meta.title.casefold()
    assert document.listening is not None
    assert len(document.listening.parts) == 4
    questions = [
        question
        for part in document.listening.parts
        for group in part.question_groups
        for question in group.questions
    ]
    assert len(questions) == 40
    types = {
        group.type.value
        for part in document.listening.parts
        for group in part.question_groups
    }
    assert types == {
        "multiple_choice",
        "matching",
        "plan_map_diagram_labelling",
        "form_note_table_flowchart_completion",
        "sentence_completion",
        "short_answer",
    }
    for part in document.listening.parts:
        assert part.audio.url.startswith("/sample-audio/")
        assert part.audio.mime_type == "audio/mpeg"


def test_public_speaking_sample_payload_is_valid_synthetic_speaking() -> None:
    payload = load_public_speaking_sample_payload()
    document = validate_test_document(payload)

    assert document.meta.id == PUBLIC_SPEAKING_SAMPLE_SLUG
    assert document.meta.source == "synthetic"
    assert document.meta.skill.value == "speaking"
    assert "cambridge" not in document.meta.title.casefold()
    assert document.speaking is not None
    assert document.speaking.part1_prompts
    assert document.speaking.part2.prep_sec == 60
    assert document.speaking.part2.speak_sec == 120
    assert document.speaking.part3_discussion
    assert document.speaking.recording is None


def test_public_writing_sample_payload_is_valid_synthetic_writing() -> None:
    payload = load_public_writing_sample_payload()
    document = validate_test_document(payload)

    assert document.meta.id == PUBLIC_WRITING_SAMPLE_SLUG
    assert document.meta.source == "synthetic"
    assert document.meta.skill.value == "writing"
    assert "cambridge" not in document.meta.title.casefold()


@pytest.mark.db
def test_seed_inserts_public_sample_idempotently(db_session: Session) -> None:
    first = seed_public_sample(db_session)
    second = seed_public_sample(db_session)

    count = db_session.scalar(
        select(func.count()).select_from(Test).where(Test.slug == PUBLIC_SAMPLE_SLUG)
    )

    assert first.id == second.id
    assert count == 1
    assert second.status == TestStatus.PUBLISHED
    assert second.payload["meta"]["id"] == PUBLIC_SAMPLE_SLUG


@pytest.mark.db
def test_seed_inserts_public_writing_sample_idempotently(db_session: Session) -> None:
    first = seed_public_writing_sample(db_session)
    second = seed_public_writing_sample(db_session)

    count = db_session.scalar(
        select(func.count()).select_from(Test).where(Test.slug == PUBLIC_WRITING_SAMPLE_SLUG)
    )

    assert first.id == second.id
    assert count == 1
    assert second.status == TestStatus.PUBLISHED
    assert second.payload["meta"]["id"] == PUBLIC_WRITING_SAMPLE_SLUG


@pytest.mark.db
def test_seed_inserts_public_listening_sample_idempotently(db_session: Session) -> None:
    first = seed_public_listening_sample(db_session)
    second = seed_public_listening_sample(db_session)

    count = db_session.scalar(
        select(func.count()).select_from(Test).where(Test.slug == PUBLIC_LISTENING_SAMPLE_SLUG)
    )

    assert first.id == second.id
    assert count == 1
    assert second.status == TestStatus.PUBLISHED
    assert second.payload["meta"]["id"] == PUBLIC_LISTENING_SAMPLE_SLUG


@pytest.mark.db
def test_seed_inserts_public_speaking_sample_idempotently(db_session: Session) -> None:
    first = seed_public_speaking_sample(db_session)
    second = seed_public_speaking_sample(db_session)

    count = db_session.scalar(
        select(func.count()).select_from(Test).where(Test.slug == PUBLIC_SPEAKING_SAMPLE_SLUG)
    )

    assert first.id == second.id
    assert count == 1
    assert second.status == TestStatus.PUBLISHED
    assert second.payload["meta"]["id"] == PUBLIC_SPEAKING_SAMPLE_SLUG


@pytest.mark.db
def test_seed_public_samples_inserts_reading_writing_listening_and_speaking(
    db_session: Session,
) -> None:
    first = seed_public_samples(db_session)
    second = seed_public_samples(db_session)

    slugs = {test.slug for test in first}
    assert slugs == {
        PUBLIC_SAMPLE_SLUG,
        PUBLIC_WRITING_SAMPLE_SLUG,
        PUBLIC_LISTENING_SAMPLE_SLUG,
        PUBLIC_SPEAKING_SAMPLE_SLUG,
    }
    assert [test.id for test in first] == [test.id for test in second]
