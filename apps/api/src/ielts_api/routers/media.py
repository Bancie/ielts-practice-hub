from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field

from ielts_api.media import (
    MediaPurpose,
    MediaValidationError,
    assert_upload_allowed,
    is_storage_key,
    media_limits,
    new_storage_key,
)
from ielts_api.storage import (
    LocalMediaStorage,
    MediaStorage,
    get_media_storage,
    local_storage_enabled,
)

router = APIRouter(prefix="/media", tags=["media"])
MediaStore = Annotated[MediaStorage, Depends(get_media_storage)]

UPLOAD_EXPIRES_IN = 300
DOWNLOAD_EXPIRES_IN = 7200


class ApiModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MediaUploadRequest(ApiModel):
    purpose: MediaPurpose
    mime_type: str = Field(min_length=1)
    byte_size: int = Field(gt=0)


class MediaUploadResponse(ApiModel):
    storage_key: str
    upload_url: str
    method: Literal["PUT"] = "PUT"
    headers: dict[str, str]
    expires_in: int
    max_bytes: int


class MediaDownloadRequest(ApiModel):
    storage_key: str = Field(min_length=1)


class MediaDownloadResponse(ApiModel):
    storage_key: str
    download_url: str
    expires_in: int


class MediaLimit(ApiModel):
    mime_types: list[str]
    max_bytes: int


class MediaLimitsResponse(ApiModel):
    listening_audio: MediaLimit
    speaking_recording: MediaLimit
    image: MediaLimit


@router.get("/limits", response_model=MediaLimitsResponse)
def get_media_limits() -> MediaLimitsResponse:
    limits = media_limits()
    return MediaLimitsResponse(
        listening_audio=MediaLimit(**limits["listening_audio"]),
        speaking_recording=MediaLimit(**limits["speaking_recording"]),
        image=MediaLimit(**limits["image"]),
    )


@router.post("/uploads", response_model=MediaUploadResponse)
def create_media_upload(payload: MediaUploadRequest, storage: MediaStore) -> MediaUploadResponse:
    mime_type = payload.mime_type.strip().lower()
    try:
        purpose = assert_upload_allowed(
            purpose=payload.purpose,
            mime_type=mime_type,
            byte_size=payload.byte_size,
        )
    except MediaValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    storage_key = new_storage_key(purpose=purpose, mime_type=mime_type)
    upload_url = storage.presign_upload(
        storage_key=storage_key,
        mime_type=mime_type,
        byte_size=payload.byte_size,
        expires_in=UPLOAD_EXPIRES_IN,
    )
    limits = media_limits()
    return MediaUploadResponse(
        storage_key=storage_key,
        upload_url=upload_url,
        headers={
            "Content-Type": mime_type,
            "Content-Length": str(payload.byte_size),
        },
        expires_in=UPLOAD_EXPIRES_IN,
        max_bytes=limits[purpose]["max_bytes"],
    )


@router.post("/downloads", response_model=MediaDownloadResponse)
def create_media_download(
    payload: MediaDownloadRequest,
    storage: MediaStore,
) -> MediaDownloadResponse:
    storage_key = payload.storage_key.strip()
    if not is_storage_key(storage_key):
        raise HTTPException(status_code=422, detail="Invalid media storage key")
    if storage.head_object(storage_key) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media object not found")
    download_url = storage.presign_download(
        storage_key=storage_key,
        expires_in=DOWNLOAD_EXPIRES_IN,
    )
    return MediaDownloadResponse(
        storage_key=storage_key,
        download_url=download_url,
        expires_in=DOWNLOAD_EXPIRES_IN,
    )


def _local_storage(storage: MediaStorage) -> LocalMediaStorage:
    if not local_storage_enabled() or not isinstance(storage, LocalMediaStorage):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    return storage


@router.put("/objects/{storage_key:path}", include_in_schema=False)
async def put_local_media_object(
    storage_key: str,
    request: Request,
    storage: MediaStore,
) -> Response:
    local = _local_storage(storage)
    if not is_storage_key(storage_key):
        raise HTTPException(status_code=422, detail="Invalid media storage key")
    body = await request.body()
    local.write_object(storage_key, body)
    return Response(status_code=status.HTTP_200_OK)


@router.get("/objects/{storage_key:path}", include_in_schema=False)
def get_local_media_object(storage_key: str, storage: MediaStore) -> Response:
    local = _local_storage(storage)
    if not is_storage_key(storage_key):
        raise HTTPException(status_code=422, detail="Invalid media storage key")
    payload = local.read_object(storage_key)
    head = local.head_object(storage_key)
    if payload is None or head is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Media object not found")
    return Response(content=payload, media_type=head.content_type or "application/octet-stream")
