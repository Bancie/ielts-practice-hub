from __future__ import annotations

import pytest

from ielts_api.media import (
    AUDIO_MAX_BYTES,
    IMAGE_MAX_BYTES,
    MediaValidationError,
    assert_upload_allowed,
    is_storage_key,
    validate_media_reference,
)


def test_listening_mp3_within_limit_is_allowed() -> None:
    assert_upload_allowed(
        purpose="listening_audio",
        mime_type="audio/mpeg",
        byte_size=1_024_000,
    )


def test_speaking_webm_within_limit_is_allowed() -> None:
    assert_upload_allowed(
        purpose="speaking_recording",
        mime_type="audio/webm",
        byte_size=512_000,
    )


def test_image_webp_within_limit_is_allowed() -> None:
    assert_upload_allowed(
        purpose="image",
        mime_type="image/webp",
        byte_size=200_000,
    )


@pytest.mark.parametrize(
    ("purpose", "mime_type"),
    [
        ("listening_audio", "audio/wav"),
        ("listening_audio", "video/mp4"),
        ("speaking_recording", "audio/wav"),
        ("speaking_recording", "audio/mpeg"),
        ("image", "image/gif"),
        ("image", "application/pdf"),
    ],
)
def test_disallowed_mime_types_are_rejected(purpose: str, mime_type: str) -> None:
    with pytest.raises(MediaValidationError, match="MIME"):
        assert_upload_allowed(purpose=purpose, mime_type=mime_type, byte_size=1024)


def test_oversized_audio_is_rejected() -> None:
    with pytest.raises(MediaValidationError, match="size"):
        assert_upload_allowed(
            purpose="listening_audio",
            mime_type="audio/mpeg",
            byte_size=AUDIO_MAX_BYTES + 1,
        )


def test_oversized_image_is_rejected() -> None:
    with pytest.raises(MediaValidationError, match="size"):
        assert_upload_allowed(
            purpose="image",
            mime_type="image/png",
            byte_size=IMAGE_MAX_BYTES + 1,
        )


def test_zero_byte_upload_is_rejected() -> None:
    with pytest.raises(MediaValidationError, match="size"):
        assert_upload_allowed(
            purpose="listening_audio",
            mime_type="audio/mpeg",
            byte_size=0,
        )


def test_storage_key_pattern_accepts_issued_keys() -> None:
    assert is_storage_key("listening/550e8400-e29b-41d4-a716-446655440000.mp3")
    assert is_storage_key("speaking/550e8400-e29b-41d4-a716-446655440000.webm")
    assert is_storage_key("images/550e8400-e29b-41d4-a716-446655440000.webp")


@pytest.mark.parametrize(
    "value",
    [
        "../secret.mp3",
        "listening/../../etc/passwd",
        "listening/part-1.mp3",
        "audio/550e8400-e29b-41d4-a716-446655440000.mp3",
        "listening/550e8400-e29b-41d4-a716-446655440000.wav",
        "/listening/550e8400-e29b-41d4-a716-446655440000.mp3",
    ],
)
def test_storage_key_pattern_rejects_unsafe_or_unknown_keys(value: str) -> None:
    assert is_storage_key(value) is False


def test_https_fixture_url_is_accepted() -> None:
    validate_media_reference("https://example.invalid/audio/listening-part-1.mp3")


def test_relative_public_sample_path_is_accepted() -> None:
    validate_media_reference("/sample-charts/library-visits.svg")


@pytest.mark.parametrize(
    "value",
    [
        "javascript:alert(1)",
        "data:audio/mpeg;base64,AAAA",
        "file:///tmp/audio.mp3",
        "http://example.invalid/audio.mp3",
        "https://user:pass@example.invalid/audio.mp3",
        "https://example.invalid/audio.mp3?X-Amz-Signature=abc",
        "listening/../../secret.mp3",
    ],
)
def test_unsafe_media_references_are_rejected(value: str) -> None:
    with pytest.raises(MediaValidationError):
        validate_media_reference(value)
