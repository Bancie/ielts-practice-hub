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


def load_public_sample_payload() -> dict[str, Any]:
    raw = files("ielts_api.seed_data").joinpath(PUBLIC_SAMPLE_RESOURCE).read_text(encoding="utf-8")
    payload = json.loads(raw)
    document = validate_test_document(payload)
    return document.model_dump(mode="json")


def seed_public_sample(session: Session) -> Test:
    payload = load_public_sample_payload()
    meta = payload["meta"]
    existing = session.scalar(select(Test).where(Test.slug == PUBLIC_SAMPLE_SLUG))
    now = datetime.now(UTC)

    if existing is None:
        test = Test(
            slug=PUBLIC_SAMPLE_SLUG,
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


def main() -> None:
    session_factory = get_session_factory()
    with session_factory() as session:
        test = seed_public_sample(session)
        session.commit()
        print(f"Seeded public sample test {test.slug} ({test.id})")


if __name__ == "__main__":
    main()
