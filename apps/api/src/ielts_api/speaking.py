from __future__ import annotations

from typing import Any

from ielts_api.media import SPEAKING_MAX_BYTES, is_storage_key, purpose_for_storage_key

ALLOWED_SPEAKING_MIME_TYPES = frozenset({"audio/webm", "audio/ogg", "audio/mp4"})
SPEAKING_ANSWER_KEYS = frozenset({"part1", "part2", "part3"})
RECORDING_FIELDS = frozenset(
    {"prompt_index", "storage_key", "duration_sec", "mime_type", "byte_size"}
)
PART2_FIELDS = RECORDING_FIELDS | {"notes"}


class SpeakingAnswerError(ValueError):
    """Raised when Speaking attempt answers fail validation."""


def validate_speaking_answers(
    answers: dict[str, Any],
    *,
    speaking_payload: dict[str, Any] | None = None,
    require_complete: bool = False,
) -> dict[str, Any]:
    extra = set(answers) - SPEAKING_ANSWER_KEYS
    if extra:
        raise SpeakingAnswerError("Speaking answers may only include part1, part2, and part3")

    if "part1" in answers:
        _validate_prompt_recordings(answers["part1"], part="part1")
    if "part2" in answers:
        _validate_part2(answers["part2"])
    if "part3" in answers:
        _validate_prompt_recordings(answers["part3"], part="part3")

    if require_complete:
        _require_complete_recordings(answers, speaking_payload or {})
    return answers


def _validate_prompt_recordings(value: Any, *, part: str) -> None:
    if not isinstance(value, list):
        raise SpeakingAnswerError(f"Speaking {part} answers must be a list of recordings")
    for index, item in enumerate(value):
        if not isinstance(item, dict):
            raise SpeakingAnswerError(f"Speaking {part} recording {index} must be an object")
        extra = set(item) - RECORDING_FIELDS
        if extra:
            raise SpeakingAnswerError(f"Speaking {part} recording {index} has unknown fields")
        prompt_index = item.get("prompt_index", index)
        if not isinstance(prompt_index, int) or prompt_index < 0:
            raise SpeakingAnswerError(
                f"Speaking {part} recording {index} has an invalid prompt_index"
            )
        if _has_recording(item):
            _validate_recording_fields(item, label=f"{part} recording {index}")


def _validate_part2(value: Any) -> None:
    if not isinstance(value, dict):
        raise SpeakingAnswerError("Speaking part2 answers must be an object")
    extra = set(value) - PART2_FIELDS
    if extra:
        raise SpeakingAnswerError("Speaking part2 answers have unknown fields")
    notes = value.get("notes")
    if notes is not None and not isinstance(notes, str):
        raise SpeakingAnswerError("Speaking part2 notes must be a string")
    if _has_recording(value):
        _validate_recording_fields(value, label="part2 recording")


def _has_recording(value: dict[str, Any]) -> bool:
    return any(value.get(field) is not None for field in ("storage_key", "mime_type", "byte_size"))


def _validate_recording_fields(value: dict[str, Any], *, label: str) -> None:
    storage_key = value.get("storage_key")
    mime_type = value.get("mime_type")
    duration_sec = value.get("duration_sec")
    byte_size = value.get("byte_size")

    if not isinstance(storage_key, str) or not is_storage_key(storage_key):
        raise SpeakingAnswerError(f"Speaking {label} needs a valid storage_key")
    if purpose_for_storage_key(storage_key) != "speaking_recording":
        raise SpeakingAnswerError(f"Speaking {label} must use a speaking storage key")
    normalized_mime = mime_type.strip().lower() if isinstance(mime_type, str) else ""
    if normalized_mime not in ALLOWED_SPEAKING_MIME_TYPES:
        raise SpeakingAnswerError(
            f"Speaking {label} must use compressed audio/webm, audio/ogg, or audio/mp4"
        )
    if not isinstance(duration_sec, int) or duration_sec <= 0:
        raise SpeakingAnswerError(f"Speaking {label} needs a positive duration_sec")
    if not isinstance(byte_size, int) or byte_size <= 0 or byte_size > SPEAKING_MAX_BYTES:
        raise SpeakingAnswerError(
            f"Speaking {label} exceeds the recording size cap of {SPEAKING_MAX_BYTES} bytes"
        )


def _require_complete_recordings(answers: dict[str, Any], speaking_payload: dict[str, Any]) -> None:
    part1_prompts = speaking_payload.get("part1_prompts") or []
    part3_prompts = speaking_payload.get("part3_discussion") or []
    part1 = answers.get("part1")
    part2 = answers.get("part2")
    part3 = answers.get("part3")

    if not isinstance(part1, list) or len(part1) != len(part1_prompts):
        raise SpeakingAnswerError("Speaking submit requires a recording for every Part 1 prompt")
    if not all(isinstance(item, dict) and item.get("storage_key") for item in part1):
        raise SpeakingAnswerError("Speaking submit requires a recording for every Part 1 prompt")
    if not isinstance(part2, dict) or not part2.get("storage_key"):
        raise SpeakingAnswerError("Speaking submit requires a Part 2 recording")
    if not isinstance(part3, list) or len(part3) != len(part3_prompts):
        raise SpeakingAnswerError("Speaking submit requires a recording for every Part 3 prompt")
    if not all(isinstance(item, dict) and item.get("storage_key") for item in part3):
        raise SpeakingAnswerError("Speaking submit requires a recording for every Part 3 prompt")
