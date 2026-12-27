from __future__ import annotations

from copy import deepcopy
from typing import Any

from conftest import load_fixture


def reading_document(
    *,
    question_count: int = 3,
    slug: str = "synthetic-reading-001",
) -> dict[str, Any]:
    if question_count == 3:
        payload = deepcopy(load_fixture("reading_valid.json"))
        payload["meta"]["id"] = slug
        return payload

    questions_per_passage = [question_count // 3] * 3
    for index in range(question_count % 3):
        questions_per_passage[index] += 1

    passages: list[dict[str, Any]] = []
    number = 1
    for passage_number, count in enumerate(questions_per_passage, start=1):
        questions = []
        for _ in range(count):
            questions.append(
                {
                    "number": number,
                    "prompt": f"Synthetic question {number}.",
                    "options": ["TRUE", "FALSE", "NOT GIVEN"],
                    "answer_key": "TRUE",
                    "accepted_variants": ["T"],
                }
            )
            number += 1
        passages.append(
            {
                "passage_number": passage_number,
                "title": f"Synthetic passage {passage_number}",
                "text": f"Synthetic passage {passage_number} text for grading coverage.",
                "question_groups": [
                    {
                        "type": "identifying_information",
                        "instruction": "Do the following statements agree with the information?",
                        "word_limit": None,
                        "questions": questions,
                    }
                ],
            }
        )

    return {
        "schema_version": "v1",
        "meta": {
            "id": slug,
            "skill": "reading",
            "source": "synthetic",
            "title": "Synthetic 40-question reading test",
            "duration_sec": 3600,
            "mode": "academic",
        },
        "reading": {"passages": passages},
    }


def writing_document(*, slug: str = "synthetic-writing-001") -> dict[str, Any]:
    payload = deepcopy(load_fixture("writing_valid.json"))
    payload["meta"]["id"] = slug
    return payload


def speaking_document(*, slug: str = "synthetic-speaking-001") -> dict[str, Any]:
    payload = deepcopy(load_fixture("speaking_valid.json"))
    payload["meta"]["id"] = slug
    speaking = payload.get("speaking")
    if isinstance(speaking, dict):
        speaking.pop("recording", None)
    return payload


def listening_document(
    *,
    question_count: int = 4,
    slug: str = "synthetic-listening-001",
) -> dict[str, Any]:
    if question_count == 4:
        payload = deepcopy(load_fixture("listening_valid.json"))
        payload["meta"]["id"] = slug
        return payload

    questions_per_part = [question_count // 4] * 4
    for index in range(question_count % 4):
        questions_per_part[index] += 1

    types = (
        "form_note_table_flowchart_completion",
        "multiple_choice",
        "matching",
        "plan_map_diagram_labelling",
        "sentence_completion",
        "short_answer",
    )
    parts: list[dict[str, Any]] = []
    number = 1
    for part_number, count in enumerate(questions_per_part, start=1):
        questions = []
        for _ in range(count):
            questions.append(
                {
                    "number": number,
                    "prompt": f"Synthetic listening question {number}.",
                    "options": ["A harbour", "B station", "C park"],
                    "answer_key": "B",
                    "accepted_variants": ["b"],
                }
            )
            number += 1
        group_type = types[(part_number - 1) % len(types)]
        group: dict[str, Any] = {
            "type": group_type,
            "instruction": "Choose the correct letter, A, B or C.",
            "word_limit": None,
            "questions": questions,
        }
        if group_type == "plan_map_diagram_labelling":
            group["image_url"] = "/sample-maps/harbour-plan.svg"
        parts.append(
            {
                "part_number": part_number,
                "audio": {
                    "url": f"https://example.invalid/audio/listening-part-{part_number}.mp3",
                    "duration_sec": 180,
                    "mime_type": "audio/mpeg",
                },
                "question_groups": [group],
            }
        )

    return {
        "schema_version": "v1",
        "meta": {
            "id": slug,
            "skill": "listening",
            "source": "synthetic",
            "title": "Synthetic 40-question listening test",
            "duration_sec": 1800,
            "mode": "academic",
        },
        "listening": {"parts": parts},
    }


def listening_answer_key(document: dict[str, Any]) -> dict[str, str]:
    answers: dict[str, str] = {}
    for part in document["listening"]["parts"]:
        for group in part["question_groups"]:
            for question in group["questions"]:
                key = question["answer_key"]
                answers[str(question["number"])] = key if isinstance(key, str) else key[0]
    return answers


def reading_answer_key(document: dict[str, Any]) -> dict[str, str]:
    answers: dict[str, str] = {}
    for passage in document["reading"]["passages"]:
        for group in passage["question_groups"]:
            for question in group["questions"]:
                key = question["answer_key"]
                answers[str(question["number"])] = key if isinstance(key, str) else key[0]
    return answers


def strip_keys_present(payload: dict[str, Any]) -> bool:
    reading = payload.get("reading") or {}
    for passage in reading.get("passages") or []:
        for group in passage.get("question_groups") or []:
            for question in group.get("questions") or []:
                if question.get("answer_key") is not None:
                    return True
                if question.get("accepted_variants"):
                    return True
    return False
