from fastapi.testclient import TestClient

from conftest import load_fixture
from ielts_api.main import app

client = TestClient(app)


def test_openapi_exposes_four_skill_models() -> None:
    response = client.get("/openapi.json")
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
    ):
        assert name in schemas


def test_validate_endpoint_accepts_valid_reading() -> None:
    response = client.post("/schema/v1/validate", json=load_fixture("reading_valid.json"))
    assert response.status_code == 200
    body = response.json()
    assert body["ok"] is True
    assert body["document"]["meta"]["skill"] == "reading"


def test_validate_endpoint_rejects_missing_answer_key() -> None:
    response = client.post(
        "/schema/v1/validate",
        json=load_fixture("listening_missing_answer_key.json"),
    )
    assert response.status_code == 422
    detail = str(response.json()).lower()
    assert "answer_key" in detail
