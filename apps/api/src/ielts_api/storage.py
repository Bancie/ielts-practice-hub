from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Protocol

from fastapi import HTTPException, status

from ielts_api.media import (
    MediaValidationError,
    assert_stored_object_allowed,
    iter_media_references,
    validate_media_reference,
)


@dataclass(frozen=True)
class ObjectHead:
    content_type: str | None
    content_length: int | None


class MediaStorage(Protocol):
    def presign_upload(
        self,
        *,
        storage_key: str,
        mime_type: str,
        byte_size: int,
        expires_in: int,
    ) -> str: ...

    def presign_download(self, *, storage_key: str, expires_in: int) -> str: ...

    def head_object(self, storage_key: str) -> ObjectHead | None: ...


class StorageConfigError(RuntimeError):
    """Raised when Neon Object Storage environment variables are missing."""


def get_storage_bucket() -> str:
    return os.environ.get("NEON_STORAGE_BUCKET", "ielts-media").strip() or "ielts-media"


def get_storage_endpoint() -> str:
    return os.environ.get("AWS_ENDPOINT_URL_S3", "").strip()


def storage_is_configured() -> bool:
    required = (
        os.environ.get("AWS_ACCESS_KEY_ID", "").strip(),
        os.environ.get("AWS_SECRET_ACCESS_KEY", "").strip(),
        get_storage_endpoint(),
        os.environ.get("AWS_REGION", "").strip(),
    )
    return all(required)


class NeonMediaStorage:
    def __init__(self) -> None:
        if not storage_is_configured():
            raise StorageConfigError("Neon Object Storage is not configured")

        import boto3
        from botocore.config import Config

        self._bucket = get_storage_bucket()
        self._client = boto3.client(
            "s3",
            region_name=os.environ["AWS_REGION"].strip(),
            endpoint_url=get_storage_endpoint(),
            aws_access_key_id=os.environ["AWS_ACCESS_KEY_ID"].strip(),
            aws_secret_access_key=os.environ["AWS_SECRET_ACCESS_KEY"].strip(),
            config=Config(
                signature_version="s3v4",
                s3={"addressing_style": "path"},
                request_checksum_calculation="when_required",
            ),
        )

    def presign_upload(
        self,
        *,
        storage_key: str,
        mime_type: str,
        byte_size: int,
        expires_in: int,
    ) -> str:
        return self._client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": self._bucket,
                "Key": storage_key,
                "ContentType": mime_type,
                "ContentLength": byte_size,
            },
            ExpiresIn=expires_in,
        )

    def presign_download(self, *, storage_key: str, expires_in: int) -> str:
        return self._client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self._bucket, "Key": storage_key},
            ExpiresIn=expires_in,
        )

    def head_object(self, storage_key: str) -> ObjectHead | None:
        from botocore.exceptions import ClientError

        try:
            response = self._client.head_object(Bucket=self._bucket, Key=storage_key)
        except ClientError as exc:
            error_code = str(exc.response.get("Error", {}).get("Code", ""))
            if error_code in {"404", "NoSuchKey", "NotFound"}:
                return None
            raise
        length = response.get("ContentLength")
        return ObjectHead(
            content_type=response.get("ContentType"),
            content_length=int(length) if length is not None else None,
        )


def get_media_storage() -> MediaStorage:
    try:
        return NeonMediaStorage()
    except StorageConfigError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Media storage is not configured",
        ) from exc


def get_optional_media_storage() -> MediaStorage | None:
    if not storage_is_configured():
        return None
    return NeonMediaStorage()


def validate_saved_media(
    *payloads: object,
    storage: MediaStorage | None,
) -> None:
    endpoint = get_storage_endpoint() or None
    storage_keys: list[str] = []
    try:
        for payload in payloads:
            for reference in iter_media_references(payload):
                storage_key = validate_media_reference(reference, storage_endpoint=endpoint)
                if storage_key is not None:
                    storage_keys.append(storage_key)
        if not storage_keys:
            return
        if storage is None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Media storage is not configured",
            )
        seen: set[str] = set()
        for storage_key in storage_keys:
            if storage_key in seen:
                continue
            seen.add(storage_key)
            head = storage.head_object(storage_key)
            if head is None:
                raise MediaValidationError(
                    f"Stored media object {storage_key!r} was not found in storage"
                )
            assert_stored_object_allowed(
                storage_key=storage_key,
                content_type=head.content_type,
                content_length=head.content_length,
            )
    except MediaValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
