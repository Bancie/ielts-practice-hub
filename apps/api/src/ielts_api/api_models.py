from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from ielts_api.db.enums import AttemptStatus, TestStatus
from ielts_api.schema.enums import Skill, TestMode
from ielts_api.schema.models import TestDocument


class ApiModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class TestCreateRequest(ApiModel):
    document: TestDocument
    status: TestStatus = TestStatus.DRAFT
    media_refs: dict[str, Any] | None = None


class TestReplaceRequest(ApiModel):
    document: TestDocument
    status: TestStatus | None = None
    media_refs: dict[str, Any] | None = None


class TestPatchRequest(ApiModel):
    status: TestStatus | None = None
    document: TestDocument | None = None
    media_refs: dict[str, Any] | None = None


class TestRecord(ApiModel):
    id: UUID
    slug: str
    skill: Skill
    status: TestStatus
    title: str
    source: str
    mode: TestMode
    duration_sec: int
    schema_version: str
    payload: dict[str, Any]
    media_refs: dict[str, Any] | None = None
    published_at: datetime | None
    created_at: datetime
    updated_at: datetime


class TestListResponse(ApiModel):
    items: list[TestRecord]


class ValidationIssueRecord(ApiModel):
    field: str = Field(min_length=1)
    message: str = Field(min_length=1)


class TestImportErrorReport(ApiModel):
    ok: Literal[False] = False
    errors: list[ValidationIssueRecord]


class AttemptAnswersRequest(ApiModel):
    answers: dict[str, Any] = Field(default_factory=dict)
    media_refs: dict[str, Any] | None = None


class AttemptSubmitRequest(ApiModel):
    answers: dict[str, Any] | None = None
    media_refs: dict[str, Any] | None = None


class AttemptRecord(ApiModel):
    id: UUID
    test_id: UUID
    skill: Skill
    status: AttemptStatus
    answers: dict[str, Any]
    media_refs: dict[str, Any] | None = None
    raw_score: float | None
    band_score: float | None
    started_at: datetime
    submitted_at: datetime | None
    reviewed_at: datetime | None
    updated_at: datetime
    timer_paused: bool = False
    timer_paused_ms: int = 0
    timer_pause_started_at: datetime | None = None
    test: TestRecord | None = None


class MistakeItem(ApiModel):
    question_number: int | str
    given: Any = None
    expected: Any = None
    reason: str = Field(min_length=1)
    question_type: str | None = None


class CriterionFeedback(ApiModel):
    band: float | None = Field(default=None, ge=0, le=9)
    comment: str = Field(min_length=1)


class WritingTaskReview(ApiModel):
    band: float | None = Field(default=None, ge=0, le=9)
    task_achievement: CriterionFeedback | None = None
    task_response: CriterionFeedback | None = None
    coherence_and_cohesion: CriterionFeedback
    lexical_resource: CriterionFeedback
    grammatical_range_and_accuracy: CriterionFeedback


class WritingFeedback(ApiModel):
    task1: WritingTaskReview | None = None
    task2: WritingTaskReview | None = None


class ReviewFeedback(ApiModel):
    mistakes: list[MistakeItem] = Field(default_factory=list)
    writing: WritingFeedback | None = None


class WeaknessLinkWrite(ApiModel):
    book: str = Field(min_length=1)
    unit: str = Field(min_length=1)
    question_type: str | None = None
    note: str | None = None


class ReviewWriteRequest(ApiModel):
    raw_score: float | None = Field(default=None, ge=0)
    band_score: float | None = Field(default=None, ge=0, le=9)
    summary: str | None = None
    feedback: ReviewFeedback = Field(default_factory=ReviewFeedback)
    weakness_links: list[WeaknessLinkWrite] = Field(default_factory=list)


class WeaknessLinkRecord(ApiModel):
    id: UUID
    review_id: UUID
    attempt_id: UUID
    skill: Skill
    question_type: str | None
    book: str
    unit: str
    note: str | None
    created_at: datetime


class ReviewRecord(ApiModel):
    id: UUID
    attempt_id: UUID
    skill: Skill
    raw_score: float | None
    band_score: float | None
    feedback: dict[str, Any]
    summary: str | None
    created_at: datetime
    updated_at: datetime
    weakness_links: list[WeaknessLinkRecord] = Field(default_factory=list)


class ReviewListResponse(ApiModel):
    items: list[ReviewRecord]


class WeaknessLinkListResponse(ApiModel):
    items: list[WeaknessLinkRecord]


class RecurringWeaknessRecord(ApiModel):
    id: UUID
    skill: Skill
    question_type: str
    attempt_count: int
    latest_attempt_id: UUID | None
    latest_review_id: UUID | None
    book: str | None = None
    unit: str | None = None
    note: str | None = None
    linear_issue_id: str | None = None
    linear_issue_identifier: str | None = None
    linear_issue_url: str | None = None


class RecurringWeaknessListResponse(ApiModel):
    items: list[RecurringWeaknessRecord]
    recurring_attempt_threshold: int


class SkillTrendPoint(ApiModel):
    attempt_id: UUID
    recorded_at: datetime
    raw_score: float | None = None
    band_score: float | None = None
    accuracy: float | None = None


class SkillTrend(ApiModel):
    skill: Skill
    points: list[SkillTrendPoint]


class QuestionTypeTrendPoint(ApiModel):
    attempt_id: UUID
    recorded_at: datetime
    accuracy: float | None = None
    mistake_count: int = 0


class QuestionTypeTrend(ApiModel):
    skill: Skill
    question_type: str
    points: list[QuestionTypeTrendPoint]


class ProgressResponse(ApiModel):
    recurring_attempt_threshold: int
    linear_configured: bool
    skills: list[SkillTrend]
    question_types: list[QuestionTypeTrend]
    recurring_weaknesses: list[RecurringWeaknessRecord]


class LinearSyncResponse(ApiModel):
    configured: bool
    created: int
    linked: int
    skipped: int


TestListStatus = Literal["draft", "published", "all"]
