import json
import time

import pytest

from app.core.telegram import InitDataError, sign_init_data, validate_init_data

TOKEN = "123456:TEST-TOKEN"
USER = {"id": 777, "first_name": "Ali", "last_name": "Valiyev", "username": "ali", "language_code": "ru"}


def fields(**over):
    f = {"query_id": "AAE1", "user": json.dumps(USER, separators=(",", ":")), "auth_date": str(int(time.time()))}
    f.update(over)
    return f


def test_valid_init_data():
    data = validate_init_data(sign_init_data(fields(), TOKEN), TOKEN, 3600)
    assert data.user.id == 777
    assert data.user.full_name == "Ali Valiyev"
    assert data.user.language_code == "ru"


def test_signature_field_is_part_of_check_string():
    # Telegram now also sends `signature`; it must stay in the HMAC data-check-string.
    raw = sign_init_data(fields(signature="abc123"), TOKEN)
    assert validate_init_data(raw, TOKEN, 3600).user.id == 777


def test_tampered_user_is_rejected():
    raw = sign_init_data(fields(), TOKEN).replace("777", "778")
    with pytest.raises(InitDataError) as e:
        validate_init_data(raw, TOKEN, 3600)
    assert e.value.code == "INIT_DATA_INVALID"


def test_wrong_bot_token_is_rejected():
    with pytest.raises(InitDataError):
        validate_init_data(sign_init_data(fields(), "999:OTHER"), TOKEN, 3600)


def test_missing_hash():
    with pytest.raises(InitDataError):
        validate_init_data("auth_date=1&user=%7B%7D", TOKEN, 3600)


def test_expired_init_data():
    old = str(int(time.time()) - 7200)
    with pytest.raises(InitDataError) as e:
        validate_init_data(sign_init_data(fields(auth_date=old), TOKEN), TOKEN, 3600)
    assert e.value.code == "INIT_DATA_EXPIRED"


def test_bot_token_not_configured():
    with pytest.raises(InitDataError) as e:
        validate_init_data("x=1", "", 3600)
    assert e.value.code == "BOT_NOT_CONFIGURED"
