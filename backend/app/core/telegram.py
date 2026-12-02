"""Telegram Mini App initData validation.

Official algorithm (core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app):
    data_check_string = all received fields except `hash`, sorted by key, "key=value" joined by "\n"
    secret_key        = HMAC_SHA256(key="WebAppData", msg=bot_token)
    valid             = hex(HMAC_SHA256(key=secret_key, msg=data_check_string)) == hash

Note: the newer `signature` field stays inside data_check_string for this HMAC check.
initDataUnsafe from the frontend is never trusted.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from urllib.parse import parse_qsl


class InitDataError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class TelegramUser:
    id: int
    first_name: str
    last_name: str | None = None
    username: str | None = None
    language_code: str | None = None
    photo_url: str | None = None
    is_premium: bool = False

    @property
    def full_name(self) -> str:
        return " ".join(p for p in (self.first_name, self.last_name) if p).strip() or (self.username or "")


@dataclass(frozen=True)
class InitData:
    user: TelegramUser
    auth_date: int
    query_id: str | None
    start_param: str | None


def _secret_key(bot_token: str) -> bytes:
    return hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()


def sign_init_data(fields: dict[str, str], bot_token: str) -> str:
    """Build a correctly signed initData string. Used in tests and local dev tools."""
    from urllib.parse import urlencode

    check = "\n".join(f"{k}={fields[k]}" for k in sorted(fields))
    h = hmac.new(_secret_key(bot_token), check.encode(), hashlib.sha256).hexdigest()
    return urlencode({**fields, "hash": h})


def validate_init_data(raw: str, bot_token: str, max_age_seconds: int, now: int | None = None) -> InitData:
    if not bot_token:
        raise InitDataError("BOT_NOT_CONFIGURED", "Bot token is not configured on the server")
    if not raw:
        raise InitDataError("INIT_DATA_MISSING", "initData is empty")

    pairs = parse_qsl(raw, keep_blank_values=True, strict_parsing=False)
    data = dict(pairs)
    received_hash = data.pop("hash", None)
    if not received_hash:
        raise InitDataError("INIT_DATA_INVALID", "hash is missing")

    check_string = "\n".join(f"{k}={data[k]}" for k in sorted(data))
    expected = hmac.new(_secret_key(bot_token), check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, received_hash):
        raise InitDataError("INIT_DATA_INVALID", "initData signature is invalid")

    try:
        auth_date = int(data.get("auth_date", "0"))
    except ValueError:
        raise InitDataError("INIT_DATA_INVALID", "auth_date is invalid")
    now = int(time.time()) if now is None else now
    if auth_date <= 0 or now - auth_date > max_age_seconds:
        raise InitDataError("INIT_DATA_EXPIRED", "initData is expired, reopen the Mini App")

    try:
        u = json.loads(data["user"])
        user = TelegramUser(
            id=int(u["id"]),
            first_name=u.get("first_name", ""),
            last_name=u.get("last_name"),
            username=u.get("username"),
            language_code=u.get("language_code"),
            photo_url=u.get("photo_url"),
            is_premium=bool(u.get("is_premium", False)),
        )
    except (KeyError, ValueError, TypeError):
        raise InitDataError("INIT_DATA_INVALID", "user field is missing or invalid")

    return InitData(user=user, auth_date=auth_date, query_id=data.get("query_id"), start_param=data.get("start_param"))
