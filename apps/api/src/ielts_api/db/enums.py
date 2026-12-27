from enum import StrEnum

from sqlalchemy import Enum


class TestStatus(StrEnum):
    DRAFT = "draft"
    PUBLISHED = "published"


class AttemptStatus(StrEnum):
    IN_PROGRESS = "in_progress"
    SUBMITTED = "submitted"
    REVIEWED = "reviewed"


class SyncEntityType(StrEnum):
    ATTEMPT = "attempt"
    REVIEW = "review"
    WEAKNESS_LINK = "weakness_link"
    RECURRING_WEAKNESS = "recurring_weakness"


def str_enum(enum_cls: type[StrEnum], name: str) -> Enum:
    return Enum(
        enum_cls,
        name=name,
        native_enum=True,
        values_callable=lambda members: [item.value for item in members],
        validate_strings=True,
    )
