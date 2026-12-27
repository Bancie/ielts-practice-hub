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
