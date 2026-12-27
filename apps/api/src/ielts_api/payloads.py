from __future__ import annotations

from copy import deepcopy
from typing import Any


def learner_payload(payload: dict[str, Any]) -> dict[str, Any]:
    """Return a test payload with answer keys removed for exam taking."""
    cleaned = deepcopy(payload)
    reading = cleaned.get("reading")
    if isinstance(reading, dict):
        for passage in reading.get("passages") or []:
            _strip_groups(passage.get("question_groups") if isinstance(passage, dict) else None)
    listening = cleaned.get("listening")
    if isinstance(listening, dict):
        for part in listening.get("parts") or []:
            _strip_groups(part.get("question_groups") if isinstance(part, dict) else None)
    return cleaned


def _strip_groups(groups: Any) -> None:
    if not isinstance(groups, list):
        return
    for group in groups:
        if not isinstance(group, dict):
            continue
        for question in group.get("questions") or []:
            if isinstance(question, dict):
                question.pop("answer_key", None)
                question["accepted_variants"] = []
