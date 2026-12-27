from __future__ import annotations

import hashlib
import hmac
import os
from collections.abc import Callable, Mapping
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
PUBLIC_PATHS = frozenset({"/health", "/auth/login", "/auth/config", "/auth/google"})
DEFAULT_CORS_ORIGINS = (
    "http://127.0.0.1:5173",
    "http://localhost:5173",
)
GOOGLE_ISSUERS = frozenset({"accounts.google.com", "https://accounts.google.com"})
UNAUTHORIZED_GOOGLE_ACCOUNT = (
    "This Google account is not authorized to access IELTS Practice Hub."
)

GoogleTokenVerifier = Callable[[str], Mapping[str, Any]]


class AuthConfigError(RuntimeError):
    """Raised when required auth environment variables are missing."""


class GoogleAuthError(RuntimeError):
    """Raised when a Google ID token cannot be accepted."""

    def __init__(self, message: str, *, status_code: int) -> None:
        super().__init__(message)
        self.status_code = status_code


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


def password_auth_enabled() -> bool:
    return bool(os.environ.get("AUTH_PASSWORD_HASH", "").strip())


def get_google_client_id() -> str:
    return os.environ.get("GOOGLE_CLIENT_ID", "").strip()


def get_allowed_emails() -> frozenset[str]:
    raw = os.environ.get("ALLOWED_EMAILS", "")
    return frozenset(email.strip().lower() for email in raw.split(",") if email.strip())


def google_auth_enabled() -> bool:
    return bool(get_google_client_id()) and bool(get_allowed_emails())


def get_bot_api_token() -> str:
    return os.environ.get("BOT_API_TOKEN", "").strip()


def get_token_expire_minutes() -> int:
    raw = os.environ.get("AUTH_TOKEN_EXPIRE_MINUTES", "").strip()
    if not raw:
        return DEFAULT_TOKEN_EXPIRE_MINUTES
    return max(1, int(raw))


def get_token_expire_seconds() -> int:
    return get_token_expire_minutes() * 60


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


def _digest(value: str) -> bytes:
    return hashlib.sha256(value.encode("utf-8")).digest()


def bot_token_is_valid(token: str) -> bool:
    expected = get_bot_api_token()
    if not expected or not token:
        return False
    return hmac.compare_digest(_digest(token), _digest(expected))


def bearer_token_is_accepted(token: str) -> bool:
    return token_is_valid(token) or bot_token_is_valid(token)


def verify_google_id_token(credential: str) -> Mapping[str, Any]:
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    client_id = get_google_client_id()
    if not client_id:
        raise AuthConfigError("GOOGLE_CLIENT_ID is not set")
    return id_token.verify_oauth2_token(
        credential,
        google_requests.Request(),
        client_id,
    )


def get_google_token_verifier() -> GoogleTokenVerifier:
    return verify_google_id_token


def authenticate_google_credential(
    credential: str,
    verifier: GoogleTokenVerifier,
) -> None:
    if not google_auth_enabled():
        raise GoogleAuthError("Google authentication is not configured", status_code=503)

    try:
        payload = verifier(credential)
    except GoogleAuthError:
        raise
    except Exception as exc:
        raise GoogleAuthError("Invalid Google credential", status_code=401) from exc

    if not isinstance(payload, Mapping):
        raise GoogleAuthError("Invalid Google credential", status_code=401)

    issuer = payload.get("iss")
    if issuer not in GOOGLE_ISSUERS:
        raise GoogleAuthError("Invalid Google credential", status_code=401)

    if payload.get("email_verified") is not True:
        raise GoogleAuthError("Invalid Google credential", status_code=401)

    email = payload.get("email")
    if not isinstance(email, str) or not email.strip():
        raise GoogleAuthError("Invalid Google credential", status_code=401)

    if email.strip().lower() not in get_allowed_emails():
        raise GoogleAuthError(UNAUTHORIZED_GOOGLE_ACCOUNT, status_code=403)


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
        if scheme.lower() != "bearer" or not token or not bearer_token_is_accepted(token.strip()):
            await _unauthorized()(scope, receive, send)
            return

        await self.app(scope, receive, send)
