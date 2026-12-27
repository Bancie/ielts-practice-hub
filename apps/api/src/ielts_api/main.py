from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ielts_api.auth import (
    AuthConfigError,
    BearerAuthMiddleware,
    GoogleAuthError,
    GoogleTokenVerifier,
    authenticate_google_credential,
    create_access_token,
    get_auth_secret,
    get_cors_origins,
    get_google_client_id,
    get_google_token_verifier,
    get_password_hash,
    get_token_expire_seconds,
    google_auth_enabled,
    password_auth_enabled,
    verify_password,
)
from ielts_api.routers.attempts import router as attempts_router
from ielts_api.routers.media import router as media_router
from ielts_api.routers.progress import router as progress_router
from ielts_api.routers.reviews import router as reviews_router
from ielts_api.routers.tests import router as tests_router
from ielts_api.schema.enums import ListeningQuestionType, ReadingQuestionType, Skill
from ielts_api.schema.models import SchemaCatalog, TestDocument, ValidateTestResponse
from ielts_api.schema.validator import SchemaValidationError, validate_test_document


class HealthResponse(BaseModel):
    status: str


class LoginRequest(BaseModel):
    password: str = Field(min_length=1)


class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=1)


class AuthConfigResponse(BaseModel):
    google_enabled: bool
    google_client_id: str | None
    password_enabled: bool


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


def _token_response() -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(),
        expires_in=get_token_expire_seconds(),
    )


def create_app() -> FastAPI:
    app = FastAPI(
        title="IELTS Practice Hub API",
        version="0.1.0",
        description="IELTS Practice Hub API with the 4-skill JSON schema v1.",
    )

    @app.get("/health", response_model=HealthResponse)
    def health() -> HealthResponse:
        return HealthResponse(status="ok")

    @app.get("/auth/config", response_model=AuthConfigResponse)
    def auth_config() -> AuthConfigResponse:
        google_enabled = google_auth_enabled()
        return AuthConfigResponse(
            google_enabled=google_enabled,
            google_client_id=get_google_client_id() if google_enabled else None,
            password_enabled=password_auth_enabled(),
        )

    @app.post("/auth/login", response_model=TokenResponse)
    def login(payload: LoginRequest) -> TokenResponse:
        if not password_auth_enabled():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Password login is disabled",
            )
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
        return _token_response()

    @app.post("/auth/google", response_model=TokenResponse)
    def google_login(
        payload: GoogleLoginRequest,
        verifier: Annotated[GoogleTokenVerifier, Depends(get_google_token_verifier)],
    ) -> TokenResponse:
        try:
            get_auth_secret()
            authenticate_google_credential(payload.credential, verifier)
        except AuthConfigError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication is not configured",
            ) from exc
        except GoogleAuthError as exc:
            headers = (
                {"WWW-Authenticate": "Bearer"} if exc.status_code == 401 else None
            )
            raise HTTPException(
                status_code=exc.status_code,
                detail=str(exc),
                headers=headers,
            ) from exc
        return _token_response()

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
    app.include_router(progress_router)
    app.include_router(media_router)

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
