from __future__ import annotations

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ielts_api.db.enums import TestStatus
from ielts_api.db.models import Test
from ielts_api.schema.validator import validate_test_document
from ielts_api.seed import PUBLIC_SAMPLE_SLUG, load_public_sample_payload, seed_public_sample


def test_public_sample_payload_is_valid_synthetic_reading() -> None:
    payload = load_public_sample_payload()
    document = validate_test_document(payload)

    assert document.meta.id == PUBLIC_SAMPLE_SLUG
    assert document.meta.source == "synthetic"
    assert document.meta.skill.value == "reading"
    assert "cambridge" not in document.meta.title.casefold()


@pytest.mark.db
def test_seed_inserts_public_sample_idempotently(db_session: Session) -> None:
    first = seed_public_sample(db_session)
    second = seed_public_sample(db_session)

    count = db_session.scalar(
        select(func.count()).select_from(Test).where(Test.slug == PUBLIC_SAMPLE_SLUG)
    )

    assert first.id == second.id
    assert count == 1
    assert second.status == TestStatus.PUBLISHED
    assert second.payload["meta"]["id"] == PUBLIC_SAMPLE_SLUG
