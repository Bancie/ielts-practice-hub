"""IELTS 4-skill JSON schema v1."""

from ielts_api.schema.models import TestDocument
from ielts_api.schema.validator import SchemaValidationError, validate_test_document

__all__ = [
    "SchemaValidationError",
    "TestDocument",
    "validate_test_document",
]
