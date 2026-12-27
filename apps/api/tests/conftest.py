from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

FIXTURES = Path(__file__).parent / "fixtures"


def load_fixture(name: str) -> dict[str, Any]:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


@pytest.fixture
def listening_valid() -> dict[str, Any]:
    return load_fixture("listening_valid.json")


@pytest.fixture
def reading_valid() -> dict[str, Any]:
    return load_fixture("reading_valid.json")


@pytest.fixture
def writing_valid() -> dict[str, Any]:
    return load_fixture("writing_valid.json")


@pytest.fixture
def speaking_valid() -> dict[str, Any]:
    return load_fixture("speaking_valid.json")
