"""Track recurring weaknesses and Linear action-issue links.

Revision ID: 0002_recurring_weaknesses
Revises: 0001_create_core_tables
Create Date: 2026-12-27 17:40:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0002_recurring_weaknesses"
down_revision: str | Sequence[str] | None = "0001_create_core_tables"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # PostgreSQL cannot use a newly added enum value in the same transaction.
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE sync_entity_type ADD VALUE IF NOT EXISTS 'recurring_weakness'")

    op.create_table(
        "recurring_weaknesses",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "skill",
            postgresql.ENUM(
                "listening",
                "reading",
                "writing",
                "speaking",
                name="skill",
                create_type=False,
            ),
            nullable=False,
        ),
        sa.Column("question_type", sa.Text(), nullable=False),
        sa.Column("attempt_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("latest_review_id", sa.Uuid(), nullable=True),
        sa.Column("latest_attempt_id", sa.Uuid(), nullable=True),
        sa.Column("book", sa.Text(), nullable=True),
        sa.Column("unit", sa.Text(), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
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
        sa.CheckConstraint("attempt_count >= 0", name="ck_recurring_weaknesses_attempt_count"),
        sa.CheckConstraint(
            "char_length(question_type) > 0",
            name="ck_recurring_weaknesses_question_type_present",
        ),
        sa.ForeignKeyConstraint(["latest_attempt_id"], ["attempts.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["latest_review_id"], ["reviews.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("skill", "question_type", name="uq_recurring_weaknesses_skill_type"),
    )
    op.create_index(
        "ix_recurring_weaknesses_skill",
        "recurring_weaknesses",
        ["skill"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_recurring_weaknesses_skill", table_name="recurring_weaknesses")
    op.drop_table("recurring_weaknesses")
    # PostgreSQL cannot drop a single enum value without recreating the type.
    # The unused `recurring_weakness` label is left in place.
