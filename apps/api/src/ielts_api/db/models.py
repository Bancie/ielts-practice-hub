from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    Text,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ielts_api.db.base import Base
from ielts_api.db.enums import AttemptStatus, SyncEntityType, TestStatus, str_enum
from ielts_api.schema.enums import Skill, TestMode

SKILL_ENUM = str_enum(Skill, "skill")
TEST_MODE_ENUM = str_enum(TestMode, "test_mode")
TEST_STATUS_ENUM = str_enum(TestStatus, "test_status")
ATTEMPT_STATUS_ENUM = str_enum(AttemptStatus, "attempt_status")
SYNC_ENTITY_TYPE_ENUM = str_enum(SyncEntityType, "sync_entity_type")


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class Test(TimestampMixin, Base):
    __tablename__ = "tests"
    __table_args__ = (
        CheckConstraint("duration_sec > 0", name="ck_tests_duration_sec_positive"),
        Index("ix_tests_skill_status", "skill", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    skill: Mapped[Skill] = mapped_column(SKILL_ENUM, nullable=False)
    status: Mapped[TestStatus] = mapped_column(
        TEST_STATUS_ENUM,
        nullable=False,
        server_default=TestStatus.DRAFT.value,
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    source: Mapped[str] = mapped_column(Text, nullable=False)
    mode: Mapped[TestMode] = mapped_column(TEST_MODE_ENUM, nullable=False)
    duration_sec: Mapped[int] = mapped_column(Integer, nullable=False)
    schema_version: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        server_default="v1",
    )
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    media_refs: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    attempts: Mapped[list[Attempt]] = relationship(back_populates="test")


class Attempt(Base):
    __tablename__ = "attempts"
    __table_args__ = (
        CheckConstraint(
            "band_score IS NULL OR (band_score >= 0 AND band_score <= 9)",
            name="ck_attempts_band_score_range",
        ),
        CheckConstraint(
            "raw_score IS NULL OR raw_score >= 0",
            name="ck_attempts_raw_score_non_negative",
        ),
        Index("ix_attempts_skill_status_submitted_at", "skill", "status", "submitted_at"),
        Index("ix_attempts_test_id", "test_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    test_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("tests.id", ondelete="RESTRICT"),
        nullable=False,
    )
    skill: Mapped[Skill] = mapped_column(SKILL_ENUM, nullable=False)
    status: Mapped[AttemptStatus] = mapped_column(
        ATTEMPT_STATUS_ENUM,
        nullable=False,
        server_default=AttemptStatus.IN_PROGRESS.value,
    )
    answers: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'{}'::jsonb"),
    )
    raw_score: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    band_score: Mapped[Decimal | None] = mapped_column(Numeric(3, 1), nullable=True)
    media_refs: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    test: Mapped[Test] = relationship(back_populates="attempts")
    review: Mapped[Review | None] = relationship(back_populates="attempt", uselist=False)
    weakness_links: Mapped[list[WeaknessLink]] = relationship(back_populates="attempt")


class Review(TimestampMixin, Base):
    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("attempt_id", name="uq_reviews_attempt_id"),
        CheckConstraint(
            "band_score IS NULL OR (band_score >= 0 AND band_score <= 9)",
            name="ck_reviews_band_score_range",
        ),
        CheckConstraint(
            "raw_score IS NULL OR raw_score >= 0",
            name="ck_reviews_raw_score_non_negative",
        ),
        Index("ix_reviews_skill_created_at", "skill", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("attempts.id", ondelete="CASCADE"),
        nullable=False,
    )
    skill: Mapped[Skill] = mapped_column(SKILL_ENUM, nullable=False)
    raw_score: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    band_score: Mapped[Decimal | None] = mapped_column(Numeric(3, 1), nullable=True)
    feedback: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'{}'::jsonb"),
    )
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)

    attempt: Mapped[Attempt] = relationship(back_populates="review")
    weakness_links: Mapped[list[WeaknessLink]] = relationship(back_populates="review")


class WeaknessLink(Base):
    __tablename__ = "weakness_links"
    __table_args__ = (
        CheckConstraint("char_length(book) > 0", name="ck_weakness_links_book_present"),
        CheckConstraint("char_length(unit) > 0", name="ck_weakness_links_unit_present"),
        Index("ix_weakness_links_review_id", "review_id"),
        Index("ix_weakness_links_attempt_id", "attempt_id"),
        Index("ix_weakness_links_skill", "skill"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    review_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("reviews.id", ondelete="CASCADE"),
        nullable=False,
    )
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("attempts.id", ondelete="CASCADE"),
        nullable=False,
    )
    skill: Mapped[Skill] = mapped_column(SKILL_ENUM, nullable=False)
    question_type: Mapped[str | None] = mapped_column(Text, nullable=True)
    book: Mapped[str] = mapped_column(Text, nullable=False)
    unit: Mapped[str] = mapped_column(Text, nullable=False)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    review: Mapped[Review] = relationship(back_populates="weakness_links")
    attempt: Mapped[Attempt] = relationship(back_populates="weakness_links")


class RecurringWeakness(TimestampMixin, Base):
    __tablename__ = "recurring_weaknesses"
    __table_args__ = (
        UniqueConstraint("skill", "question_type", name="uq_recurring_weaknesses_skill_type"),
        CheckConstraint("attempt_count >= 0", name="ck_recurring_weaknesses_attempt_count"),
        CheckConstraint(
            "char_length(question_type) > 0",
            name="ck_recurring_weaknesses_question_type_present",
        ),
        Index("ix_recurring_weaknesses_skill", "skill"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    skill: Mapped[Skill] = mapped_column(SKILL_ENUM, nullable=False)
    question_type: Mapped[str] = mapped_column(Text, nullable=False)
    attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    latest_review_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid,
        ForeignKey("reviews.id", ondelete="SET NULL"),
        nullable=True,
    )
    latest_attempt_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid,
        ForeignKey("attempts.id", ondelete="SET NULL"),
        nullable=True,
    )
    book: Mapped[str | None] = mapped_column(Text, nullable=True)
    unit: Mapped[str | None] = mapped_column(Text, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)


class SyncRef(TimestampMixin, Base):
    __tablename__ = "sync_refs"
    __table_args__ = (
        UniqueConstraint("entity_type", "entity_id", name="uq_sync_refs_entity"),
        CheckConstraint(
            "toggl_entry_id IS NOT NULL OR linear_issue_id IS NOT NULL",
            name="ck_sync_refs_external_id_present",
        ),
        Index("ix_sync_refs_toggl_entry_id", "toggl_entry_id"),
        Index("ix_sync_refs_linear_issue_id", "linear_issue_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    entity_type: Mapped[SyncEntityType] = mapped_column(SYNC_ENTITY_TYPE_ENUM, nullable=False)
    entity_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False)
    toggl_entry_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    linear_issue_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    extra: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
