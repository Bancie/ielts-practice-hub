from __future__ import annotations

from decimal import Decimal

import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from conftest import fetch_enum_labels
from ielts_api.db.enums import AttemptStatus, SyncEntityType, TestStatus
from ielts_api.db.models import Attempt, Review, SyncRef, Test, WeaknessLink
from ielts_api.schema.enums import Skill, TestMode

pytestmark = pytest.mark.db

CORE_TABLES = {
    "tests",
    "attempts",
    "reviews",
    "weakness_links",
    "sync_refs",
    "recurring_weaknesses",
}


def _published_reading_test(**overrides: object) -> Test:
    values: dict[str, object] = {
        "slug": "constraint-reading-001",
        "skill": Skill.READING,
        "status": TestStatus.PUBLISHED,
        "title": "Constraint reading sample",
        "source": "synthetic",
        "mode": TestMode.ACADEMIC,
        "duration_sec": 3600,
        "schema_version": "v1",
        "payload": {"schema_version": "v1", "meta": {"id": "constraint-reading-001"}},
    }
    values.update(overrides)
    return Test(**values)


def test_core_tables_exist(db_engine) -> None:
    table_names = set(inspect(db_engine).get_table_names())
    assert CORE_TABLES <= table_names


def test_status_enums_match_expected_values(db_engine) -> None:
    assert fetch_enum_labels(db_engine, "test_status") == ["draft", "published"]
    assert fetch_enum_labels(db_engine, "attempt_status") == [
        "in_progress",
        "submitted",
        "reviewed",
    ]
    assert fetch_enum_labels(db_engine, "skill") == [
        "listening",
        "reading",
        "writing",
        "speaking",
    ]


def test_jsonb_columns_are_used_for_payloads_and_answers(db_engine) -> None:
    inspector = inspect(db_engine)
    tests_columns = {column["name"]: column for column in inspector.get_columns("tests")}
    attempts_columns = {column["name"]: column for column in inspector.get_columns("attempts")}
    reviews_columns = {column["name"]: column for column in inspector.get_columns("reviews")}

    assert tests_columns["payload"]["type"].__class__.__name__ == "JSONB"
    assert attempts_columns["answers"]["type"].__class__.__name__ == "JSONB"
    assert reviews_columns["feedback"]["type"].__class__.__name__ == "JSONB"
    assert "media_refs" in tests_columns
    assert "media_refs" in attempts_columns


def test_schema_has_no_anki_columns(db_engine) -> None:
    inspector = inspect(db_engine)
    for table_name in CORE_TABLES:
        column_names = [column["name"] for column in inspector.get_columns(table_name)]
        assert all("anki" not in name for name in column_names)


def test_relational_stat_columns_exist(db_engine) -> None:
    inspector = inspect(db_engine)
    tests_columns = {column["name"] for column in inspector.get_columns("tests")}
    attempts_columns = {column["name"] for column in inspector.get_columns("attempts")}
    reviews_columns = {column["name"] for column in inspector.get_columns("reviews")}

    assert {"skill", "status", "created_at", "updated_at"} <= tests_columns
    assert {"skill", "status", "raw_score", "band_score", "submitted_at"} <= attempts_columns
    assert {"skill", "raw_score", "band_score", "created_at"} <= reviews_columns


def test_invalid_test_status_is_rejected(db_session: Session) -> None:
    db_session.add(_published_reading_test())
    db_session.flush()

    with pytest.raises(Exception, match="invalid input value for enum test_status"):
        db_session.execute(
            text("UPDATE tests SET status = 'archived' WHERE slug = 'constraint-reading-001'")
        )
        db_session.flush()


def test_invalid_attempt_status_is_rejected(db_session: Session) -> None:
    test = _published_reading_test()
    db_session.add(test)
    db_session.flush()
    attempt = Attempt(test_id=test.id, skill=Skill.READING, status=AttemptStatus.IN_PROGRESS)
    db_session.add(attempt)
    db_session.flush()

    with pytest.raises(Exception, match="invalid input value for enum attempt_status"):
        db_session.execute(
            text("UPDATE attempts SET status = 'pending_review' WHERE id = :attempt_id"),
            {"attempt_id": attempt.id},
        )
        db_session.flush()


def test_attempt_requires_existing_test(db_session: Session) -> None:
    db_session.add(
        Attempt(
            test_id="00000000-0000-0000-0000-000000000001",
            skill=Skill.READING,
            status=AttemptStatus.IN_PROGRESS,
        )
    )
    with pytest.raises(IntegrityError):
        db_session.flush()


def test_review_is_unique_per_attempt(db_session: Session) -> None:
    test = _published_reading_test()
    db_session.add(test)
    db_session.flush()
    attempt = Attempt(
        test_id=test.id,
        skill=Skill.READING,
        status=AttemptStatus.SUBMITTED,
        raw_score=Decimal("32"),
        band_score=Decimal("7.0"),
    )
    db_session.add(attempt)
    db_session.flush()
    db_session.add(
        Review(
            attempt_id=attempt.id,
            skill=Skill.READING,
            raw_score=Decimal("32"),
            band_score=Decimal("7.0"),
            feedback={"mistakes": []},
        )
    )
    db_session.flush()
    db_session.add(
        Review(
            attempt_id=attempt.id,
            skill=Skill.READING,
            feedback={"mistakes": []},
        )
    )
    with pytest.raises(IntegrityError):
        db_session.flush()


def test_band_score_must_be_within_ielts_range(db_session: Session) -> None:
    test = _published_reading_test()
    db_session.add(test)
    db_session.flush()
    db_session.add(
        Attempt(
            test_id=test.id,
            skill=Skill.READING,
            status=AttemptStatus.SUBMITTED,
            band_score=Decimal("9.5"),
        )
    )
    with pytest.raises(IntegrityError):
        db_session.flush()


def test_weakness_link_requires_book_and_unit(db_session: Session) -> None:
    test = _published_reading_test()
    db_session.add(test)
    db_session.flush()
    attempt = Attempt(test_id=test.id, skill=Skill.READING, status=AttemptStatus.REVIEWED)
    db_session.add(attempt)
    db_session.flush()
    review = Review(attempt_id=attempt.id, skill=Skill.READING, feedback={})
    db_session.add(review)
    db_session.flush()
    db_session.add(
        WeaknessLink(
            review_id=review.id,
            attempt_id=attempt.id,
            skill=Skill.READING,
            book="",
            unit="Unit 3",
        )
    )
    with pytest.raises(IntegrityError):
        db_session.flush()


def test_sync_ref_requires_toggl_or_linear_id(db_session: Session) -> None:
    db_session.add(
        SyncRef(
            entity_type=SyncEntityType.ATTEMPT,
            entity_id="00000000-0000-0000-0000-000000000002",
        )
    )
    with pytest.raises(IntegrityError):
        db_session.flush()


def test_duration_must_be_positive(db_session: Session) -> None:
    db_session.add(_published_reading_test(duration_sec=0, slug="constraint-reading-002"))
    with pytest.raises(IntegrityError):
        db_session.flush()
