"""Leaving the app before the mission starts: penalty, blacklist, auto-block, admin unblock."""
import asyncio
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import update

from app.core.database import SessionLocal
from app.models import User, UserProfile
from app.services import discipline
from tests.test_game import admin, login, make_mission, player, state, team  # noqa: F401 (admin is a fixture)


def run(coro):
    return asyncio.run(coro)


async def _penalize(user_id: str):
    async with SessionLocal() as s:
        return await discipline.penalize_exit_if_needed(s, uuid.UUID(user_id))


async def _set(user_id: str, **user_fields):
    async with SessionLocal() as s:
        xp = user_fields.pop("xp", None)
        if user_fields:
            await s.execute(update(User).where(User.id == uuid.UUID(user_id)).values(**user_fields))
        if xp is not None:
            await s.execute(update(UserProfile).where(UserProfile.user_id == uuid.UUID(user_id)).values(xp=xp))
        await s.commit()


def me(client, p):
    return client.get("/api/v1/users/me", headers=p["h"]).json()["data"]


def pair_up(client, admin, mid, p, q):
    """p joins (q is already waiting or joins too) and the admin forms the team."""
    for x in (p, q):
        if state(client, x)["state"] == "idle":
            assert client.post(f"/api/v1/missions/{mid}/join", headers=x["h"], json={}).status_code == 200
    client.post(f"/api/v1/admin/missions/{mid}/match-now", headers=admin["h"])
    s = state(client, p)
    assert s["state"] == "in_team", s
    return s["team_id"]


def test_exit_kicks_from_pre_mission_team_and_costs_xp(client, admin):
    mid = make_mission(client, admin)
    a, b, c = player(client, 1, "Aziza"), player(client, 2, "Bekzod"), player(client, 3, "Nodir")
    for x in (a, b, c):
        client.post(f"/api/v1/missions/{mid}/join", headers=x["h"], json={})
    client.post(f"/api/v1/admin/missions/{mid}/match-now", headers=admin["h"])
    tid = state(client, a)["team_id"]
    run(_set(c["id"], xp=150))

    assert run(_penalize(c["id"])) == "warning"
    assert state(client, c)["state"] == "idle"
    d = me(client, c)
    assert d["xp"] == 130 and d["level"] == 2
    assert d["discipline"]["exit_strikes"] == 1 and d["discipline"]["penalty_count"] == 1
    t = team(client, a, tid)
    assert t["status"] == "LEADER_VOTING"  # two players left: the team goes on
    assert {m["first_name"]: m["status"] for m in t["members"]}["Nodir"] == "left"

    # with one player left the team is disbanded and the other goes back to the queue
    assert run(_penalize(b["id"])) == "warning"
    assert team(client, a, tid)["status"] == "CANCELLED"
    assert state(client, a)["state"] == "waiting"

    # nobody to penalise: not in a team
    assert run(_penalize(c["id"])) is None


def test_no_penalty_once_the_mission_has_started(client, admin):
    mid = make_mission(client, admin)
    a, b = player(client, 1, "Aziza"), player(client, 2, "Bekzod")
    tid = pair_up(client, admin, mid, a, b)
    for x in (a, b):
        client.post(f"/api/v1/teams/{tid}/vote", headers=x["h"], json={"candidate_user_id": a["id"]})
    assert client.post(f"/api/v1/teams/{tid}/start", headers=a["h"]).status_code == 200
    assert team(client, a, tid)["status"] == "MISSION_ACTIVE"
    assert run(_penalize(b["id"])) is None
    assert me(client, b)["discipline"]["penalty_count"] == 0


def test_strikes_blacklist_then_block_and_admin_unblock(client, admin):
    mid = make_mission(client, admin)
    bad, buddy = player(client, 1, "Sardor"), player(client, 2, "Bekzod")

    def strike():
        pair_up(client, admin, mid, bad, buddy)
        return run(_penalize(bad["id"]))

    for round_ in range(2):
        assert [strike() for _ in range(3)] == ["warning", "warning", "blacklist"]
        d = me(client, bad)["discipline"]
        assert d["blacklist_count"] == round_ + 1 and d["exit_strikes"] == 0 and d["blacklisted_until"]
        r = client.post(f"/api/v1/missions/{mid}/join", headers=bad["h"], json={})
        assert r.status_code == 403 and r.json()["error_code"] == "BLACKLISTED"
        listed = client.get("/api/v1/admin/users", headers=admin["h"], params={"status": "blacklisted"}).json()["data"]
        assert listed["total"] == 1
        if round_ == 0:  # the first blacklist is lifted by time
            run(_set(bad["id"], blacklisted_until=datetime.now(timezone.utc) - timedelta(seconds=1)))
        else:  # the second by an admin
            client.post(f"/api/v1/admin/users/{bad['id']}/unblacklist", headers=admin["h"])
        assert me(client, bad)["discipline"]["blacklisted_until"] is None

    assert [strike() for _ in range(3)] == ["warning", "warning", "block"]
    assert client.get("/api/v1/users/me", headers=bad["h"]).status_code == 401
    r = client.post("/api/v1/auth/telegram", json={"init_data": _init_data(1, "Sardor")})
    assert r.status_code == 403 and r.json()["error_code"] == "USER_AUTO_BLOCKED"

    detail = client.get(f"/api/v1/admin/users/{bad['id']}", headers=admin["h"]).json()["data"]
    assert detail["block_reason"] == "auto" and len(detail["penalties"]) == 9
    assert [p["action"] for p in detail["penalties"]][:3] == ["block", "warning", "warning"]
    stats = client.get("/api/v1/admin/analytics", headers=admin["h"]).json()["data"]
    assert stats["blocked"] == 1 and stats["penalties_24h"] == 9

    # only an admin lifts the block, and it is a fresh start
    client.post(f"/api/v1/admin/users/{bad['id']}/unblock", headers=admin["h"])
    again = login(client, 1, "Sardor")
    assert again["user"]["discipline"]["blacklist_count"] == 0 and again["user"]["discipline"]["penalty_count"] == 9


def _init_data(tg_id, name):
    import json
    import time

    from app.core.telegram import sign_init_data
    from tests.conftest import BOT_TOKEN
    return sign_init_data({"user": json.dumps({"id": tg_id, "first_name": name}), "auth_date": str(int(time.time()))}, BOT_TOKEN)


def test_presence_grace_timer(monkeypatch):
    calls = []

    async def fake_penalize(session, user_id):
        calls.append(user_id)

    monkeypatch.setattr(discipline, "penalize_exit_if_needed", fake_penalize)
    monkeypatch.setattr(discipline.settings, "exit_grace_seconds", 0.05)
    p = discipline.Presence()
    monkeypatch.setattr(discipline, "presence", p)

    async def scenario():
        u = uuid.uuid4()
        c1 = p.connect(u)
        p.set_away(u, c1, True)          # app hidden...
        await asyncio.sleep(0.02)
        p.set_away(u, c1, False)         # ...back within the grace period: nothing happens
        await asyncio.sleep(0.1)
        assert calls == []
        c2 = p.connect(u)                # second device
        p.disconnect(u, c1)              # still present on the other one
        await asyncio.sleep(0.1)
        assert calls == []
        p.disconnect(u, c2)              # really gone
        await asyncio.sleep(0.1)
        assert calls == [u]
        never = uuid.uuid4()             # never opened the app: no timer at all
        p.set_away(never, 999, True)
        await asyncio.sleep(0.1)
        assert calls == [u]

    run(scenario())
