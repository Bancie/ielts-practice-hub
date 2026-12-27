from __future__ import annotations

import os
from datetime import UTC, datetime, timedelta
from typing import Any

import bcrypt
import jwt
from jwt.exceptions import InvalidTokenError
from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

ALGORITHM = "HS256"
TOKEN_SUBJECT = "owner"
DEFAULT_TOKEN_EXPIRE_MINUTES = 12 * 60
PUBLIC_PATHS = frozenset({"/health", "/auth/login"})
DEFAULT_CORS_ORIGINS = (
    "http://127.0.0.1:5173",
    "http://localhost:5173",
)


class AuthConfigError(RuntimeError):
    """Raised when required auth environment variables are missing."""


def get_auth_secret() -> str:
    secret = os.environ.get("AUTH_SECRET", "").strip()
    if not secret:
        raise AuthConfigError("AUTH_SECRET is not set")
    return secret


def get_password_hash() -> str:
    password_hash = os.environ.get("AUTH_PASSWORD_HASH", "").strip()
    if not password_hash:
        raise AuthConfigError("AUTH_PASSWORD_HASH is not set")
    return password_hash


def get_token_expire_minutes() -> int:
    raw = os.environ.get("AUTH_TOKEN_EXPIRE_MINUTES", "").strip()
    if not raw:
        return DEFAULT_TOKEN_EXPIRE_MINUTES
    return max(1, int(raw))


def get_cors_origins() -> list[str]:
    raw = os.environ.get("CORS_ORIGINS", "").strip()
    if not raw:
        return list(DEFAULT_CORS_ORIGINS)
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str) -> bool:
    try:
        password_hash = get_password_hash()
    except AuthConfigError:
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token() -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": TOKEN_SUBJECT,
        "iat": now,
        "exp": now + timedelta(minutes=get_token_expire_minutes()),
    }
    return jwt.encode(payload, get_auth_secret(), algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    payload = jwt.decode(token, get_auth_secret(), algorithms=[ALGORITHM])
    if payload.get("sub") != TOKEN_SUBJECT:
        raise InvalidTokenError("Invalid token subject")
    return payload


def token_is_valid(token: str) -> bool:
    try:
        decode_access_token(token)
    except (AuthConfigError, InvalidTokenError):
        return False
    return True


def _unauthorized() -> JSONResponse:
    return JSONResponse(
        {"detail": "Not authenticated"},
        status_code=401,
        headers={"WWW-Authenticate": "Bearer"},
    )


class BearerAuthMiddleware:
    """Reject requests that lack a valid Bearer token, except public paths."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        if scope["method"] == "OPTIONS" or scope["path"] in PUBLIC_PATHS:
            await self.app(scope, receive, send)
            return

        authorization = Headers(scope=scope).get("authorization", "")
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token or not token_is_valid(token.strip()):
            await _unauthorized()(scope, receive, send)
            return

        await self.app(scope, receive, send)
