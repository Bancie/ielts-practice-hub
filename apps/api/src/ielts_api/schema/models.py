from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from ielts_api.schema.enums import (
    ChartType,
    EssayType,
    ListeningQuestionType,
    ReadingQuestionType,
    Skill,
    TestMode,
)


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class TestMeta(StrictModel):
    id: str = Field(min_length=1)
    skill: Skill
    source: str = Field(min_length=1)
    title: str = Field(min_length=1)
    duration_sec: int = Field(gt=0)
    mode: TestMode


class AudioMetadata(StrictModel):
    url: str = Field(min_length=1)
    storage_key: str | None = None
    duration_sec: int = Field(gt=0)
    mime_type: str = Field(min_length=1)


class Question(StrictModel):
    number: int = Field(ge=1)
    prompt: str = Field(min_length=1)
    options: list[str] | None = None
    answer_key: str | list[str] | None = None
    accepted_variants: list[str] = Field(default_factory=list)


class ListeningQuestionGroup(StrictModel):
    type: ListeningQuestionType
    instruction: str = Field(min_length=1)
    word_limit: int | None = Field(default=None, ge=1)
    image_url: str | None = Field(default=None, min_length=1)
    questions: list[Question] = Field(min_length=1)


class ReadingQuestionGroup(StrictModel):
    type: ReadingQuestionType
    instruction: str = Field(min_length=1)
    word_limit: int | None = Field(default=None, ge=1)
    image_url: str | None = Field(default=None, min_length=1)
    questions: list[Question] = Field(min_length=1)


class ListeningPart(StrictModel):
    part_number: int = Field(ge=1, le=4)
    audio: AudioMetadata
    question_groups: list[ListeningQuestionGroup] = Field(min_length=1)


class ListeningContent(StrictModel):
    parts: list[ListeningPart]


class ReadingPassage(StrictModel):
    passage_number: int = Field(ge=1, le=3)
    title: str = Field(min_length=1)
    text: str = Field(min_length=1)
    question_groups: list[ReadingQuestionGroup] = Field(min_length=1)


class ReadingContent(StrictModel):
    passages: list[ReadingPassage]


class WritingTask1(StrictModel):
    chart_type: ChartType
    image_url: str = Field(min_length=1)
    prompt: str = Field(min_length=1)
    min_words: Literal[150] = 150


class WritingTask2(StrictModel):
    essay_type: EssayType
    prompt: str = Field(min_length=1)
    min_words: Literal[250] = 250


class WritingContent(StrictModel):
    task1: WritingTask1
    task2: WritingTask2


class SpeakingCueCard(StrictModel):
    topic: str = Field(min_length=1)
    bullets: list[str] = Field(min_length=1)
    prep_sec: Literal[60] = 60
    speak_sec: Literal[120] = 120


class RecordingReference(StrictModel):
    url: str | None = None
    storage_key: str | None = None
    duration_sec: int | None = Field(default=None, gt=0)
    mime_type: str | None = None


class SpeakingContent(StrictModel):
    part1_prompts: list[str] = Field(min_length=1)
    part2: SpeakingCueCard
    part3_discussion: list[str] = Field(min_length=1)
    recording: RecordingReference | None = None


class TestDocument(StrictModel):
    schema_version: Literal["v1"] = "v1"
    meta: TestMeta
    listening: ListeningContent | None = None
    reading: ReadingContent | None = None
    writing: WritingContent | None = None
    speaking: SpeakingContent | None = None


class ValidateTestResponse(StrictModel):
    ok: Literal[True] = True
    document: TestDocument


class SchemaCatalog(StrictModel):
    schema_version: Literal["v1"] = "v1"
    skills: list[Skill]
    listening_question_types: list[ListeningQuestionType]
    reading_question_types: list[ReadingQuestionType]
