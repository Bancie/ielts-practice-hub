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


class TestReplaceRequest(ApiModel):
    document: TestDocument
    status: TestStatus | None = None


class TestPatchRequest(ApiModel):
    status: TestStatus | None = None
    document: TestDocument | None = None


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
    published_at: datetime | None
    created_at: datetime
    updated_at: datetime


class TestListResponse(ApiModel):
    items: list[TestRecord]


class AttemptAnswersRequest(ApiModel):
    answers: dict[str, Any] = Field(default_factory=dict)


class AttemptSubmitRequest(ApiModel):
    answers: dict[str, Any] | None = None


class AttemptRecord(ApiModel):
    id: UUID
    test_id: UUID
    skill: Skill
    status: AttemptStatus
    answers: dict[str, Any]
    raw_score: float | None
    band_score: float | None
    started_at: datetime
    submitted_at: datetime | None
    reviewed_at: datetime | None
    updated_at: datetime
    test: TestRecord | None = None


TestListStatus = Literal["draft", "published", "all"]
