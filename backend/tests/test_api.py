import json
import time

from app.core.config import normalize_database_url
from app.core.telegram import sign_init_data
from tests.conftest import BOT_TOKEN


def init_data(user_id=42, lang="uz", first_name="Ali"):
    user = {"id": user_id, "first_name": first_name, "username": "ali_b", "language_code": lang}
    return sign_init_data(
        {"query_id": "Q", "user": json.dumps(user, separators=(",", ":")), "auth_date": str(int(time.time()))},
        BOT_TOKEN,
    )


def login(client, **kw):
    r = client.post("/api/v1/auth/telegram", json={"init_data": init_data(**kw)})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["success"] is True
    return body["data"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_login_creates_user_with_language(client):
    data = login(client, lang="ru")
    u = data["user"]
    assert u["telegram_id"] == 42 and u["language"] == "ru"
    assert u["onboarding_completed"] is False and u["age_confirmed"] is False
    assert u["level"] == 1 and u["level_name"] == "New Explorer" and u["next_level_xp"] == 100


def test_login_twice_same_user(client):
    a = login(client)["user"]["id"]
    b = login(client, first_name="Alisher")
    assert b["user"]["id"] == a and b["user"]["first_name"] == "Alisher"


def test_bad_init_data_rejected(client):
    r = client.post("/api/v1/auth/telegram", json={"init_data": init_data().replace("Ali", "Bob")})
    assert r.status_code == 401
    assert r.json()["error_code"] == "INIT_DATA_INVALID"


def test_me_requires_token(client):
    r = client.get("/api/v1/users/me")
    assert r.status_code == 401 and r.json()["success"] is False


def test_onboarding_flow(client):
    tok = login(client)["access_token"]
    r = client.patch("/api/v1/users/me", json={"language": "en"}, headers=auth(tok))
    assert r.json()["data"]["language"] == "en"
    assert r.json()["data"]["onboarding_completed"] is False

    r = client.patch(
        "/api/v1/users/me",
        json={"age_confirmed": True, "city": "Bukhara", "bio": "  hi  ", "interests": ["adventure", "history", "adventure"]},
        headers=auth(tok),
    )
    d = r.json()["data"]
    assert r.status_code == 200
    assert d["city"] == "bukhara" and d["bio"] == "hi" and d["interests"] == ["adventure", "history"]
    assert d["age_confirmed"] is True and d["onboarding_completed"] is True

    me = client.get("/api/v1/users/me", headers=auth(tok)).json()["data"]
    assert me["onboarding_completed"] is True


def test_age_confirmation_cannot_be_withdrawn(client):
    tok = login(client)["access_token"]
    client.patch("/api/v1/users/me", json={"age_confirmed": True}, headers=auth(tok))
    r = client.patch("/api/v1/users/me", json={"age_confirmed": False}, headers=auth(tok))
    assert r.status_code == 400 and r.json()["error_code"] == "AGE_CONFIRMATION_LOCKED"


def test_profile_validation(client):
    tok = login(client)["access_token"]
    r = client.patch("/api/v1/users/me", json={"city": "Paris"}, headers=auth(tok))
    assert r.status_code == 422 and r.json()["error_code"] == "VALIDATION_ERROR"
    r = client.patch("/api/v1/users/me", json={"interests": ["hacking"]}, headers=auth(tok))
    assert r.status_code == 422


def test_refresh_and_token_types(client):
    data = login(client)
    r = client.post("/api/v1/auth/refresh", json={"refresh_token": data["refresh_token"]})
    assert r.status_code == 200 and r.json()["data"]["access_token"]
    # access token must not work as refresh token, and vice versa
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": data["access_token"]}).status_code == 401
    assert client.get("/api/v1/auth/me", headers=auth(data["refresh_token"])).status_code == 401


def test_dev_login_available_in_dev(client):
    r = client.post("/api/v1/auth/dev", json={})
    assert r.status_code == 200 and r.json()["data"]["user"]["telegram_id"] == 100000001


def test_neon_url_normalization():
    url, args = normalize_database_url(
        "postgresql://u:p@ep-cool-123-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    )
    assert url == "postgresql+asyncpg://u:p@ep-cool-123-pooler.eu-central-1.aws.neon.tech/neondb"
    assert args["ssl"] == "require" and args["statement_cache_size"] == 0
    url, args = normalize_database_url("postgres://u:p@host/db")
    assert url == "postgresql+asyncpg://u:p@host/db" and args == {}
