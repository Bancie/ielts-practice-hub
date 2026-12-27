from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from ielts_api.schema.enums import ListeningQuestionType, ReadingQuestionType, Skill
from ielts_api.schema.models import SchemaCatalog, TestDocument, ValidateTestResponse
from ielts_api.schema.validator import SchemaValidationError, validate_test_document

app = FastAPI(
    title="IELTS Practice Hub API",
    version="0.1.0",
    description="IELTS Practice Hub API with the 4-skill JSON schema v1.",
)


class HealthResponse(BaseModel):
    status: str


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok")


@app.get("/schema/v1", response_model=SchemaCatalog)
def get_schema_catalog() -> SchemaCatalog:
    return SchemaCatalog(
        skills=list(Skill),
        listening_question_types=list(ListeningQuestionType),
        reading_question_types=list(ReadingQuestionType),
    )


@app.post("/schema/v1/validate", response_model=ValidateTestResponse)
def validate_schema(payload: TestDocument) -> ValidateTestResponse:
    try:
        document = validate_test_document(payload.model_dump(mode="json"))
    except SchemaValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return ValidateTestResponse(document=document)
