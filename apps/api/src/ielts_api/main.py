from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ielts_api.auth import (
    AuthConfigError,
    BearerAuthMiddleware,
    create_access_token,
    get_auth_secret,
    get_cors_origins,
    get_password_hash,
    verify_password,
)
from ielts_api.routers.attempts import router as attempts_router
from ielts_api.routers.reviews import router as reviews_router
from ielts_api.routers.tests import router as tests_router
from ielts_api.schema.enums import ListeningQuestionType, ReadingQuestionType, Skill
from ielts_api.schema.models import SchemaCatalog, TestDocument, ValidateTestResponse
from ielts_api.schema.validator import SchemaValidationError, validate_test_document


class HealthResponse(BaseModel):
    status: str


class LoginRequest(BaseModel):
    password: str = Field(min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


def create_app() -> FastAPI:
    app = FastAPI(
        title="IELTS Practice Hub API",
        version="0.1.0",
        description="IELTS Practice Hub API with the 4-skill JSON schema v1.",
    )

    @app.get("/health", response_model=HealthResponse)
    def health() -> HealthResponse:
        return HealthResponse(status="ok")

    @app.post("/auth/login", response_model=TokenResponse)
    def login(payload: LoginRequest) -> TokenResponse:
        try:
            get_auth_secret()
            get_password_hash()
        except AuthConfigError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication is not configured",
            ) from exc
        if not verify_password(payload.password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return TokenResponse(access_token=create_access_token())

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

    app.include_router(tests_router)
    app.include_router(attempts_router)
    app.include_router(reviews_router)

    # Auth is added first so CORS remains the outer middleware and can answer preflight.
    app.add_middleware(BearerAuthMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=get_cors_origins(),
        allow_methods=["*"],
        allow_headers=["*"],
    )
    return app


app = create_app()
