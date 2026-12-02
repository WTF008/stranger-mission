import uuid
from datetime import datetime, timedelta, timezone

import jwt

from app.core.config import get_settings
from app.core.errors import AppError

settings = get_settings()


def _encode(sub: uuid.UUID, token_type: str, ttl: timedelta) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(sub), "type": token_type, "iat": now, "exp": now + ttl, "jti": uuid.uuid4().hex}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_tokens(user_id: uuid.UUID) -> dict[str, str]:
    return {
        "access_token": _encode(user_id, "access", timedelta(minutes=settings.jwt_access_minutes)),
        "refresh_token": _encode(user_id, "refresh", timedelta(days=settings.jwt_refresh_days)),
        "token_type": "bearer",
    }


def decode_token(token: str, expected_type: str) -> uuid.UUID:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.ExpiredSignatureError:
        raise AppError(401, "TOKEN_EXPIRED", "Token expired")
    except jwt.PyJWTError:
        raise AppError(401, "TOKEN_INVALID", "Token is invalid")
    if payload.get("type") != expected_type:
        raise AppError(401, "TOKEN_INVALID", "Wrong token type")
    try:
        return uuid.UUID(payload["sub"])
    except (KeyError, ValueError):
        raise AppError(401, "TOKEN_INVALID", "Token subject is invalid")
