from __future__ import annotations

import re
from collections.abc import Iterator
from typing import Any, Literal
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

MediaPurpose = Literal["listening_audio", "speaking_recording", "image"]

AUDIO_MAX_BYTES = 20 * 1024 * 1024
SPEAKING_MAX_BYTES = 8 * 1024 * 1024
IMAGE_MAX_BYTES = 2 * 1024 * 1024

PURPOSE_PREFIX: dict[MediaPurpose, str] = {
    "listening_audio": "listening",
    "speaking_recording": "speaking",
    "image": "images",
}
PREFIX_PURPOSE: dict[str, MediaPurpose] = {
    prefix: purpose for purpose, prefix in PURPOSE_PREFIX.items()
}

ALLOWED_MIME_TYPES: dict[MediaPurpose, frozenset[str]] = {
    "listening_audio": frozenset(
        {"audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/webm"}
    ),
    "speaking_recording": frozenset({"audio/webm", "audio/ogg", "audio/mp4"}),
    "image": frozenset({"image/jpeg", "image/png", "image/webp"}),
}
MAX_BYTES: dict[MediaPurpose, int] = {
    "listening_audio": AUDIO_MAX_BYTES,
    "speaking_recording": SPEAKING_MAX_BYTES,
    "image": IMAGE_MAX_BYTES,
}
MIME_EXTENSIONS: dict[str, str] = {
    "audio/mpeg": ".mp3",
    "audio/mp4": ".m4a",
    "audio/aac": ".aac",
    "audio/ogg": ".ogg",
    "audio/webm": ".webm",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
PREFIX_EXTENSIONS: dict[str, frozenset[str]] = {
    "listening": frozenset({".mp3", ".m4a", ".aac", ".ogg", ".webm"}),
    "speaking": frozenset({".webm", ".ogg", ".m4a"}),
    "images": frozenset({".jpg", ".jpeg", ".png", ".webp"}),
}

STORAGE_KEY_RE = re.compile(
    r"^(listening|speaking|images)/"
    r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
    r"\.(mp3|m4a|aac|ogg|webm|jpg|jpeg|png|webp)$"
)
MEDIA_FIELD_NAMES = frozenset(
    {"url", "storage_key", "image_url", "audio_url", "download_url", "upload_url"}
)
UNSAFE_SCHEMES = frozenset({"javascript", "data", "file", "blob", "http"})


class MediaValidationError(ValueError):
    """Raised when a media upload or stored reference fails validation."""


def media_limits() -> dict[str, dict[str, Any]]:
    return {
        purpose: {
            "mime_types": sorted(ALLOWED_MIME_TYPES[purpose]),
            "max_bytes": MAX_BYTES[purpose],
        }
        for purpose in PURPOSE_PREFIX
    }


def assert_upload_allowed(*, purpose: str, mime_type: str, byte_size: int) -> MediaPurpose:
    if purpose not in PURPOSE_PREFIX:
        raise MediaValidationError(f"Unknown media purpose {purpose!r}")
    typed_purpose: MediaPurpose = purpose  # type: ignore[assignment]
    normalized_mime = mime_type.strip().lower()
    if normalized_mime not in ALLOWED_MIME_TYPES[typed_purpose]:
        allowed = ", ".join(sorted(ALLOWED_MIME_TYPES[typed_purpose]))
        raise MediaValidationError(
            f"MIME type {mime_type!r} is not allowed for {purpose}. Allowed: {allowed}"
        )
    max_bytes = MAX_BYTES[typed_purpose]
    if byte_size <= 0 or byte_size > max_bytes:
        raise MediaValidationError(
            f"File size {byte_size} is outside the allowed size range 1-{max_bytes} bytes"
        )
    return typed_purpose


def new_storage_key(*, purpose: MediaPurpose, mime_type: str) -> str:
    extension = MIME_EXTENSIONS[mime_type.strip().lower()]
    return f"{PURPOSE_PREFIX[purpose]}/{uuid4()}{extension}"


def is_storage_key(value: str) -> bool:
    if not STORAGE_KEY_RE.fullmatch(value):
        return False
    prefix, filename = value.split("/", maxsplit=1)
    extension = "." + filename.rsplit(".", maxsplit=1)[-1]
    return extension in PREFIX_EXTENSIONS[prefix]


def purpose_for_storage_key(storage_key: str) -> MediaPurpose:
    prefix = storage_key.split("/", maxsplit=1)[0]
    purpose = PREFIX_PURPOSE.get(prefix)
    if purpose is None or not is_storage_key(storage_key):
        raise MediaValidationError(f"Invalid media storage key {storage_key!r}")
    return purpose


def validate_media_reference(value: str, *, storage_endpoint: str | None = None) -> str | None:
    """Validate a stored media URL or key.

    Returns a storage key when the reference points at object storage, otherwise None.
    """
    reference = value.strip()
    if not reference:
        raise MediaValidationError("Media reference must not be empty")
    if ".." in reference or "\\" in reference:
        raise MediaValidationError(f"Media reference {value!r} is not allowed")

    if is_storage_key(reference):
        return reference

    if reference.startswith("/"):
        parsed = urlparse(reference)
        if parsed.scheme or parsed.netloc or parsed.query or parsed.fragment:
            raise MediaValidationError(f"Media reference {value!r} is not allowed")
        return None

    parsed = urlparse(reference)
    scheme = parsed.scheme.lower()
    if scheme in UNSAFE_SCHEMES or scheme != "https":
        raise MediaValidationError(f"Media reference {value!r} is not allowed")
    if parsed.username or parsed.password:
        raise MediaValidationError("Media URLs must not include credentials")
    query = parse_qs(parsed.query)
    if any(key.lower().startswith("x-amz-") for key in query):
        raise MediaValidationError("Store the media storage key instead of a presigned URL")

    extracted = storage_key_from_url(reference, storage_endpoint=storage_endpoint)
    if extracted is not None:
        return extracted
    if not parsed.netloc:
        raise MediaValidationError(f"Media reference {value!r} is not allowed")
    return None


def storage_key_from_url(value: str, *, storage_endpoint: str | None) -> str | None:
    if not storage_endpoint:
        return None
    parsed = urlparse(value)
    endpoint = urlparse(storage_endpoint)
    if parsed.scheme != "https" or parsed.netloc != endpoint.netloc:
        return None
    path = parsed.path.lstrip("/")
    parts = path.split("/", maxsplit=1)
    candidate = parts[1] if len(parts) == 2 else parts[0]
    if is_storage_key(candidate):
        return candidate
    raise MediaValidationError(f"Media URL {value!r} does not contain a valid storage key")


def iter_media_references(value: Any) -> Iterator[str]:
    if isinstance(value, dict):
        for key, item in value.items():
            if key in MEDIA_FIELD_NAMES and isinstance(item, str) and item.strip():
                yield item
            else:
                yield from iter_media_references(item)
    elif isinstance(value, list):
        for item in value:
            yield from iter_media_references(item)


def assert_stored_object_allowed(
    *,
    storage_key: str,
    content_type: str | None,
    content_length: int | None,
) -> None:
    purpose = purpose_for_storage_key(storage_key)
    mime_type = (content_type or "").split(";", maxsplit=1)[0].strip().lower()
    if mime_type not in ALLOWED_MIME_TYPES[purpose]:
        raise MediaValidationError(
            f"Stored object {storage_key!r} has disallowed MIME type {content_type!r}"
        )
    max_bytes = MAX_BYTES[purpose]
    if content_length is None or content_length <= 0 or content_length > max_bytes:
        raise MediaValidationError(
            f"Stored object {storage_key!r} exceeds the allowed size limit"
        )
