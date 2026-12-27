from __future__ import annotations

import json
from datetime import UTC, datetime
from importlib.resources import files
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ielts_api.db.enums import TestStatus
from ielts_api.db.models import Test
from ielts_api.db.session import get_session_factory
from ielts_api.schema.enums import Skill, TestMode
from ielts_api.schema.validator import validate_test_document

PUBLIC_SAMPLE_SLUG = "public-sample-reading-001"
PUBLIC_SAMPLE_RESOURCE = "public_sample_reading.json"
PUBLIC_WRITING_SAMPLE_SLUG = "public-sample-writing-001"
PUBLIC_WRITING_SAMPLE_RESOURCE = "public_sample_writing.json"
PUBLIC_LISTENING_SAMPLE_SLUG = "public-sample-listening-001"
PUBLIC_LISTENING_SAMPLE_RESOURCE = "public_sample_listening.json"
PUBLIC_SPEAKING_SAMPLE_SLUG = "public-sample-speaking-001"
PUBLIC_SPEAKING_SAMPLE_RESOURCE = "public_sample_speaking.json"


def load_sample_payload(resource: str) -> dict[str, Any]:
    raw = files("ielts_api.seed_data").joinpath(resource).read_text(encoding="utf-8")
    payload = json.loads(raw)
    document = validate_test_document(payload)
    return document.model_dump(mode="json")


def load_public_sample_payload() -> dict[str, Any]:
    return load_sample_payload(PUBLIC_SAMPLE_RESOURCE)


def load_public_writing_sample_payload() -> dict[str, Any]:
    return load_sample_payload(PUBLIC_WRITING_SAMPLE_RESOURCE)


def load_public_listening_sample_payload() -> dict[str, Any]:
    return load_sample_payload(PUBLIC_LISTENING_SAMPLE_RESOURCE)


def load_public_speaking_sample_payload() -> dict[str, Any]:
    return load_sample_payload(PUBLIC_SPEAKING_SAMPLE_RESOURCE)


def seed_published_sample(session: Session, payload: dict[str, Any]) -> Test:
    meta = payload["meta"]
    slug = meta["id"]
    existing = session.scalar(select(Test).where(Test.slug == slug))
    now = datetime.now(UTC)

    if existing is None:
        test = Test(
            slug=slug,
            skill=Skill(meta["skill"]),
            status=TestStatus.PUBLISHED,
            title=meta["title"],
            source=meta["source"],
            mode=TestMode(meta["mode"]),
            duration_sec=meta["duration_sec"],
            schema_version=payload["schema_version"],
            payload=payload,
            media_refs=None,
            published_at=now,
        )
        session.add(test)
        session.flush()
        return test

    existing.skill = Skill(meta["skill"])
    existing.status = TestStatus.PUBLISHED
    existing.title = meta["title"]
    existing.source = meta["source"]
    existing.mode = TestMode(meta["mode"])
    existing.duration_sec = meta["duration_sec"]
    existing.schema_version = payload["schema_version"]
    existing.payload = payload
    existing.published_at = existing.published_at or now
    session.flush()
    return existing


def seed_public_sample(session: Session) -> Test:
    return seed_published_sample(session, load_public_sample_payload())


def seed_public_writing_sample(session: Session) -> Test:
    return seed_published_sample(session, load_public_writing_sample_payload())


def seed_public_listening_sample(session: Session) -> Test:
    return seed_published_sample(session, load_public_listening_sample_payload())


def seed_public_speaking_sample(session: Session) -> Test:
    return seed_published_sample(session, load_public_speaking_sample_payload())


def seed_public_samples(session: Session) -> list[Test]:
    return [
        seed_public_sample(session),
        seed_public_writing_sample(session),
        seed_public_listening_sample(session),
        seed_public_speaking_sample(session),
    ]


def main() -> None:
    session_factory = get_session_factory()
    with session_factory() as session:
        tests = seed_public_samples(session)
        session.commit()
        for test in tests:
            print(f"Seeded public sample test {test.slug} ({test.id})")


if __name__ == "__main__":
    main()
