from fastapi.testclient import TestClient

from conftest import TEST_PASSWORD, load_fixture
from ielts_api.main import app

client = TestClient(app)


def auth_headers() -> dict[str, str]:
    response = client.post("/auth/login", json={"password": TEST_PASSWORD})
    assert response.status_code == 200
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_openapi_exposes_four_skill_models() -> None:
    response = client.get("/openapi.json", headers=auth_headers())
    assert response.status_code == 200
    schemas = response.json()["components"]["schemas"]
    for name in (
        "TestDocument",
        "TestMeta",
        "ListeningContent",
        "ReadingContent",
        "WritingContent",
        "SpeakingContent",
        "ListeningQuestionGroup",
        "ReadingQuestionGroup",
        "Question",
        "AudioMetadata",
        "SpeakingCueCard",
        "RecordingReference",
        "ListeningQuestionType",
        "ReadingQuestionType",
        "LoginRequest",
        "GoogleLoginRequest",
        "AuthConfigResponse",
        "TokenResponse",
        "TestCreateRequest",
        "TestImportErrorReport",
        "ValidationIssueRecord",
        "TestRecord",
        "AttemptRecord",
        "AttemptAnswersRequest",
        "ReviewRecord",
        "ReviewWriteRequest",
        "WeaknessLinkRecord",
        "WeaknessLinkWrite",
        "MediaUploadRequest",
        "MediaUploadResponse",
        "MediaDownloadRequest",
        "MediaDownloadResponse",
        "MediaLimitsResponse",
    ):
        assert name in schemas


def test_validate_endpoint_accepts_valid_reading() -> None:
    response = client.post(
        "/schema/v1/validate",
        json=load_fixture("reading_valid.json"),
        headers=auth_headers(),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert body["document"]["meta"]["skill"] == "reading"


def test_validate_endpoint_rejects_missing_answer_key() -> None:
    response = client.post(
        "/schema/v1/validate",
        json=load_fixture("listening_missing_answer_key.json"),
        headers=auth_headers(),
    )
    assert response.status_code == 422
    detail = str(response.json()).lower()
    assert "answer_key" in detail
