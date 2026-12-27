"""Create core IELTS practice tables.

Revision ID: 0001_create_core_tables
Revises:
Create Date: 2026-12-27 12:45:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_create_core_tables"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SKILL_VALUES = ("listening", "reading", "writing", "speaking")
TEST_MODE_VALUES = ("academic", "general")
TEST_STATUS_VALUES = ("draft", "published")
ATTEMPT_STATUS_VALUES = ("in_progress", "submitted", "reviewed")
SYNC_ENTITY_TYPE_VALUES = ("attempt", "review", "weakness_link")


def _enum(name: str, values: tuple[str, ...]) -> postgresql.ENUM:
    return postgresql.ENUM(*values, name=name, create_type=False)


def upgrade() -> None:
    skill = postgresql.ENUM(*SKILL_VALUES, name="skill")
    test_mode = postgresql.ENUM(*TEST_MODE_VALUES, name="test_mode")
    test_status = postgresql.ENUM(*TEST_STATUS_VALUES, name="test_status")
    attempt_status = postgresql.ENUM(*ATTEMPT_STATUS_VALUES, name="attempt_status")
    sync_entity_type = postgresql.ENUM(*SYNC_ENTITY_TYPE_VALUES, name="sync_entity_type")

    skill.create(op.get_bind(), checkfirst=True)
    test_mode.create(op.get_bind(), checkfirst=True)
    test_status.create(op.get_bind(), checkfirst=True)
    attempt_status.create(op.get_bind(), checkfirst=True)
    sync_entity_type.create(op.get_bind(), checkfirst=True)

    op.create_table(
        "tests",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("slug", sa.Text(), nullable=False),
        sa.Column("skill", _enum("skill", SKILL_VALUES), nullable=False),
        sa.Column(
            "status",
            _enum("test_status", TEST_STATUS_VALUES),
            server_default="draft",
            nullable=False,
        ),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("mode", _enum("test_mode", TEST_MODE_VALUES), nullable=False),
        sa.Column("duration_sec", sa.Integer(), nullable=False),
        sa.Column("schema_version", sa.Text(), server_default="v1", nullable=False),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("media_refs", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("duration_sec > 0", name="ck_tests_duration_sec_positive"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug"),
    )
    op.create_index("ix_tests_skill_status", "tests", ["skill", "status"], unique=False)

    op.create_table(
        "attempts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("test_id", sa.Uuid(), nullable=False),
        sa.Column("skill", _enum("skill", SKILL_VALUES), nullable=False),
        sa.Column(
            "status",
            _enum("attempt_status", ATTEMPT_STATUS_VALUES),
            server_default="in_progress",
            nullable=False,
        ),
        sa.Column(
            "answers",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("raw_score", sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column("band_score", sa.Numeric(precision=3, scale=1), nullable=True),
        sa.Column("media_refs", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "band_score IS NULL OR (band_score >= 0 AND band_score <= 9)",
            name="ck_attempts_band_score_range",
        ),
        sa.CheckConstraint(
            "raw_score IS NULL OR raw_score >= 0",
            name="ck_attempts_raw_score_non_negative",
        ),
        sa.ForeignKeyConstraint(["test_id"], ["tests.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_attempts_skill_status_submitted_at",
        "attempts",
        ["skill", "status", "submitted_at"],
        unique=False,
    )
    op.create_index("ix_attempts_test_id", "attempts", ["test_id"], unique=False)

    op.create_table(
        "reviews",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("attempt_id", sa.Uuid(), nullable=False),
        sa.Column("skill", _enum("skill", SKILL_VALUES), nullable=False),
        sa.Column("raw_score", sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column("band_score", sa.Numeric(precision=3, scale=1), nullable=True),
        sa.Column(
            "feedback",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "band_score IS NULL OR (band_score >= 0 AND band_score <= 9)",
            name="ck_reviews_band_score_range",
        ),
        sa.CheckConstraint(
            "raw_score IS NULL OR raw_score >= 0",
            name="ck_reviews_raw_score_non_negative",
        ),
        sa.ForeignKeyConstraint(["attempt_id"], ["attempts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("attempt_id", name="uq_reviews_attempt_id"),
    )
    op.create_index("ix_reviews_skill_created_at", "reviews", ["skill", "created_at"], unique=False)

    op.create_table(
        "weakness_links",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("review_id", sa.Uuid(), nullable=False),
        sa.Column("attempt_id", sa.Uuid(), nullable=False),
        sa.Column("skill", _enum("skill", SKILL_VALUES), nullable=False),
        sa.Column("question_type", sa.Text(), nullable=True),
        sa.Column("book", sa.Text(), nullable=False),
        sa.Column("unit", sa.Text(), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("char_length(book) > 0", name="ck_weakness_links_book_present"),
        sa.CheckConstraint("char_length(unit) > 0", name="ck_weakness_links_unit_present"),
        sa.ForeignKeyConstraint(["attempt_id"], ["attempts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["review_id"], ["reviews.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_weakness_links_attempt_id", "weakness_links", ["attempt_id"], unique=False)
    op.create_index("ix_weakness_links_review_id", "weakness_links", ["review_id"], unique=False)
    op.create_index("ix_weakness_links_skill", "weakness_links", ["skill"], unique=False)

    op.create_table(
        "sync_refs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "entity_type",
            _enum("sync_entity_type", SYNC_ENTITY_TYPE_VALUES),
            nullable=False,
        ),
        sa.Column("entity_id", sa.Uuid(), nullable=False),
        sa.Column("toggl_entry_id", sa.Text(), nullable=True),
        sa.Column("linear_issue_id", sa.Text(), nullable=True),
        sa.Column("extra", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "toggl_entry_id IS NOT NULL OR linear_issue_id IS NOT NULL",
            name="ck_sync_refs_external_id_present",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("entity_type", "entity_id", name="uq_sync_refs_entity"),
    )
    op.create_index("ix_sync_refs_linear_issue_id", "sync_refs", ["linear_issue_id"], unique=False)
    op.create_index("ix_sync_refs_toggl_entry_id", "sync_refs", ["toggl_entry_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_sync_refs_toggl_entry_id", table_name="sync_refs")
    op.drop_index("ix_sync_refs_linear_issue_id", table_name="sync_refs")
    op.drop_table("sync_refs")

    op.drop_index("ix_weakness_links_skill", table_name="weakness_links")
    op.drop_index("ix_weakness_links_review_id", table_name="weakness_links")
    op.drop_index("ix_weakness_links_attempt_id", table_name="weakness_links")
    op.drop_table("weakness_links")

    op.drop_index("ix_reviews_skill_created_at", table_name="reviews")
    op.drop_table("reviews")

    op.drop_index("ix_attempts_test_id", table_name="attempts")
    op.drop_index("ix_attempts_skill_status_submitted_at", table_name="attempts")
    op.drop_table("attempts")

    op.drop_index("ix_tests_skill_status", table_name="tests")
    op.drop_table("tests")

    postgresql.ENUM(name="sync_entity_type").drop(op.get_bind(), checkfirst=True)
    postgresql.ENUM(name="attempt_status").drop(op.get_bind(), checkfirst=True)
    postgresql.ENUM(name="test_status").drop(op.get_bind(), checkfirst=True)
    postgresql.ENUM(name="test_mode").drop(op.get_bind(), checkfirst=True)
    postgresql.ENUM(name="skill").drop(op.get_bind(), checkfirst=True)
