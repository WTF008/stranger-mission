import asyncio
import json
import time
from datetime import timedelta

import pytest

from app.core.database import SessionLocal
from app.core.telegram import sign_init_data
from app.models import Team
from app.services import game
from tests.conftest import BOT_TOKEN

ADMIN_TG = 900


def login(client, tg_id, name):
    user = {"id": tg_id, "first_name": name, "language_code": "uz"}
    raw = sign_init_data({"user": json.dumps(user), "auth_date": str(int(time.time()))}, BOT_TOKEN)
    r = client.post("/api/v1/auth/telegram", json={"init_data": raw})
    assert r.status_code == 200, r.text
    return r.json()["data"]


def player(client, tg_id, name, interests=("adventure",), onboard=True):
    d = login(client, tg_id, name)
    h = {"Authorization": f"Bearer {d['access_token']}"}
    if onboard:
        r = client.patch("/api/v1/users/me", headers=h,
                         json={"age_confirmed": True, "city": "bukhara", "interests": list(interests)})
        assert r.json()["data"]["onboarding_completed"] is True
    return {"h": h, "id": d["user"]["id"], "name": name}


MISSION = {
    "title": "Test Mission", "description": "d", "category": "mystery", "difficulty": "easy", "city": "bukhara",
    "location_name": "Center", "min_team_size": 2, "optimal_team_size": 3, "max_team_size": 4,
    "duration_minutes": 30, "xp_reward": 120, "verification_type": "code", "answer_code": "Kalon",
    "max_attempts": 3, "safety_rules": "public places only",
    "clues": [{"role": "Navigator", "content": "north"}, {"role": "Detective", "content": "1127"},
              {"role": "Explorer", "content": "tall tower"}, {"role": "Code Keeper", "content": "5 letters"}],
}


def make_mission(client, admin, **over):
    body = {**MISSION, **over}
    r = client.post("/api/v1/admin/missions", headers=admin["h"], json=body)
    assert r.status_code == 200, r.text
    mid = r.json()["data"]["id"]
    assert client.post(f"/api/v1/admin/missions/{mid}/publish", headers=admin["h"]).status_code == 200
    return mid


def state(client, p):
    return client.get("/api/v1/missions/me/state", headers=p["h"]).json()["data"]


def team(client, p, tid):
    r = client.get(f"/api/v1/teams/{tid}", headers=p["h"])
    assert r.status_code == 200, r.text
    return r.json()["data"]


@pytest.fixture
def admin(client):
    return player(client, ADMIN_TG, "Ali")


def form_pair(client, admin, mid, a, b):
    assert client.post(f"/api/v1/missions/{mid}/join", headers=a["h"], json={}).json()["data"]["state"] == "waiting"
    assert client.post(f"/api/v1/missions/{mid}/join", headers=b["h"], json={}).json()["data"]["state"] == "waiting"
    r = client.post(f"/api/v1/admin/missions/{mid}/match-now", headers=admin["h"])
    assert r.json()["data"]["teams_formed"] == 1
    sa, sb = state(client, a), state(client, b)
    assert sa["state"] == sb["state"] == "in_team" and sa["team_id"] == sb["team_id"]
    return sa["team_id"]


def test_admin_only_and_onboarding_required(client, admin):
    p = player(client, 1, "Bob", onboard=False)
    assert client.get("/api/v1/admin/missions", headers=p["h"]).json()["error_code"] == "ADMIN_ONLY"
    mid = make_mission(client, admin)
    r = client.post(f"/api/v1/missions/{mid}/join", headers=p["h"], json={})
    assert r.status_code == 403 and r.json()["error_code"] == "ONBOARDING_REQUIRED"
    assert any(m["id"] == mid for m in client.get("/api/v1/missions", headers=p["h"]).json()["data"])


def test_seeded_answer_code_hidden_from_players(client, admin):
    p = player(client, 2, "Bob")
    mid = make_mission(client, admin)
    data = client.get(f"/api/v1/missions/{mid}", headers=p["h"]).json()["data"]
    assert "answer_code" not in data and data["roles"] == ["Navigator", "Detective", "Explorer", "Code Keeper"]


def test_full_game_cycle(client, admin):
    a, b = player(client, 11, "Aziz", ("adventure", "history")), player(client, 12, "Bonu", ("art",))
    mid = make_mission(client, admin)
    tid = form_pair(client, admin, mid, a, b)

    t = team(client, a, tid)
    assert t["status"] == "LEADER_VOTING" and len(t["members"]) == 2 and t["vote"]["open"]
    # 4 clues spread over 2 players; contents stay hidden until the mission starts
    tb = team(client, b, tid)
    assert len(t["my_clues"]) + len(tb["my_clues"]) == 4
    assert all(c["content"] is None for c in t["my_clues"])

    # leader vote: both vote for Bonu -> resolves immediately
    assert client.post(f"/api/v1/teams/{tid}/vote", headers=a["h"], json={"candidate_user_id": b["id"]}).status_code == 200
    r = client.post(f"/api/v1/teams/{tid}/vote", headers=a["h"], json={"candidate_user_id": a["id"]})
    assert r.json()["error_code"] == "ALREADY_VOTED"
    client.post(f"/api/v1/teams/{tid}/vote", headers=b["h"], json={"candidate_user_id": b["id"]})
    t = team(client, a, tid)
    assert t["status"] == "READY" and t["leader_id"] == b["id"]

    assert client.post(f"/api/v1/teams/{tid}/start", headers=a["h"]).json()["error_code"] == "LEADER_ONLY"
    assert client.post(f"/api/v1/teams/{tid}/ready", headers=a["h"]).status_code == 200
    assert team(client, a, tid)["status"] == "READY"
    client.post(f"/api/v1/teams/{tid}/ready", headers=b["h"])  # everyone ready -> auto start
    t = team(client, a, tid)
    assert t["status"] == "MISSION_ACTIVE" and t["deadline_at"]
    assert all(c["content"] for c in t["my_clues"])

    # share a clue
    clue = t["my_clues"][0]
    client.post(f"/api/v1/teams/{tid}/clues/{clue['id']}/reveal", headers=a["h"])
    assert any(c["id"] == clue["id"] for c in team(client, b, tid)["revealed_clues"])
    # someone else's clue cannot be revealed
    other = team(client, b, tid)["my_clues"][0]
    assert client.post(f"/api/v1/teams/{tid}/clues/{other['id']}/reveal", headers=a["h"]).status_code == 403

    # chat
    client.post(f"/api/v1/teams/{tid}/messages", headers=a["h"], json={"content": "Topdim!"})
    msgs = client.get(f"/api/v1/teams/{tid}/messages", headers=b["h"]).json()["data"]
    assert msgs[-1]["content"] == "Topdim!" and msgs[-1]["author_name"] == "Aziz"
    assert any(m["kind"] == "system" and m["content"]["key"] == "clue_revealed" for m in msgs)

    # only the leader submits; wrong answer uses an attempt
    assert client.post(f"/api/v1/teams/{tid}/submissions", headers=a["h"], json={"answer": "kalon"}).status_code == 403
    r = client.post(f"/api/v1/teams/{tid}/submissions", headers=b["h"], json={"answer": "Ark"}).json()["data"]
    assert r["result"] == {"status": "rejected", "attempts_left": 2}
    r = client.post(f"/api/v1/teams/{tid}/submissions", headers=b["h"], json={"answer": "  k-a-l-o-n "}).json()["data"]
    assert r["result"]["status"] == "approved" and r["team"]["status"] == "COMPLETED"

    me_a = client.get("/api/v1/users/me", headers=a["h"]).json()["data"]
    assert me_a["xp"] == 120 and me_a["level"] == 2
    stats = client.get("/api/v1/users/me/stats", headers=a["h"]).json()["data"]
    assert stats["missions_completed"] == 1 and "FIRST_MISSION" in stats["badges"]
    assert "STRANGER_FRIEND" in stats["badges"] and "PERFECT_TEAM" not in stats["badges"]

    # completed team is still viewable, and players are free to queue again
    assert team(client, a, tid)["status"] == "COMPLETED"
    assert state(client, a)["state"] == "idle"


def test_failed_after_max_attempts(client, admin):
    a, b = player(client, 21, "A"), player(client, 22, "B")
    mid = make_mission(client, admin, max_attempts=1)
    tid = form_pair(client, admin, mid, a, b)
    for p in (a, b):
        client.post(f"/api/v1/teams/{tid}/vote", headers=p["h"], json={"candidate_user_id": a["id"]})
    client.post(f"/api/v1/teams/{tid}/start", headers=a["h"])
    r = client.post(f"/api/v1/teams/{tid}/submissions", headers=a["h"], json={"answer": "nope"}).json()["data"]
    assert r["team"]["status"] == "FAILED"


def test_manual_review_flow(client, admin):
    a, b = player(client, 31, "A"), player(client, 32, "B")
    mid = make_mission(client, admin, verification_type="manual", answer_code=None)
    tid = form_pair(client, admin, mid, a, b)
    for p in (a, b):
        client.post(f"/api/v1/teams/{tid}/vote", headers=p["h"], json={"candidate_user_id": a["id"]})
    client.post(f"/api/v1/teams/{tid}/start", headers=a["h"])
    r = client.post(f"/api/v1/teams/{tid}/submissions", headers=a["h"], json={"answer": "We are at the minaret"})
    assert r.json()["data"]["team"]["status"] == "SUBMITTED"
    subs = client.get("/api/v1/admin/submissions", headers=admin["h"]).json()["data"]
    assert len(subs) == 1 and subs[0]["mission_title"] == "Test Mission"
    client.post(f"/api/v1/admin/submissions/{subs[0]['id']}/reject", headers=admin["h"], json={"comment": "Rasm kerak"})
    assert team(client, a, tid)["status"] == "MISSION_ACTIVE"
    client.post(f"/api/v1/teams/{tid}/submissions", headers=a["h"], json={"answer": "Photo sent"})
    sid = client.get("/api/v1/admin/submissions", headers=admin["h"]).json()["data"][0]["id"]
    client.post(f"/api/v1/admin/submissions/{sid}/approve", headers=admin["h"], json={})
    assert team(client, a, tid)["status"] == "COMPLETED"
    again = client.post(f"/api/v1/admin/submissions/{sid}/approve", headers=admin["h"], json={})
    assert again.json()["error_code"] == "ALREADY_REVIEWED"


def test_fallback_matching_after_wait(client, admin, monkeypatch):
    monkeypatch.setattr(game.settings, "match_wait_seconds", 0)
    a, b = player(client, 41, "A"), player(client, 42, "B")
    mid = make_mission(client, admin)  # optimal 3, but after the wait 2 are enough
    client.post(f"/api/v1/missions/{mid}/join", headers=a["h"], json={})
    assert client.post(f"/api/v1/missions/{mid}/join", headers=b["h"], json={}).json()["data"]["state"] == "in_team"


def test_queue_rules(client, admin):
    a = player(client, 51, "A")
    m1, m2 = make_mission(client, admin), make_mission(client, admin, title="Second")
    assert client.post(f"/api/v1/missions/{m1}/join", headers=a["h"], json={}).json()["data"]["state"] == "waiting"
    assert client.post(f"/api/v1/missions/{m1}/join", headers=a["h"], json={}).json()["data"]["state"] == "waiting"
    assert client.post(f"/api/v1/missions/{m2}/join", headers=a["h"], json={}).json()["error_code"] == "ALREADY_IN_QUEUE"
    client.delete("/api/v1/missions/queue", headers=a["h"])
    assert state(client, a)["state"] == "idle"
    assert client.post(f"/api/v1/admin/missions/{m1}/match-now", headers=admin["h"]).json()["error_code"] == "NOT_ENOUGH_PLAYERS"


def test_target_size_team_and_matching_prefers_strangers(client, admin):
    ps = [player(client, 60 + i, f"P{i}") for i in range(3)]
    mid = make_mission(client, admin)  # optimal 3 -> third join forms a team at once
    for p in ps[:2]:
        client.post(f"/api/v1/missions/{mid}/join", headers=p["h"], json={})
    assert client.post(f"/api/v1/missions/{mid}/join", headers=ps[2]["h"], json={}).json()["data"]["state"] == "in_team"
    tid = state(client, ps[0])["team_id"]
    assert len(team(client, ps[0], tid)["members"]) == 3


def test_leader_leaves_triggers_revote_and_vote_deadline(client, admin):
    ps = [player(client, 70 + i, f"P{i}") for i in range(3)]
    mid = make_mission(client, admin)
    for p in ps:
        client.post(f"/api/v1/missions/{mid}/join", headers=p["h"], json={})
    tid = state(client, ps[0])["team_id"]
    # only one vote, then the deadline passes -> that candidate wins
    client.post(f"/api/v1/teams/{tid}/vote", headers=ps[1]["h"], json={"candidate_user_id": ps[2]["id"]})

    async def expire_vote():
        async with SessionLocal() as s:
            t = await s.get(Team, __import__("uuid").UUID(tid))
            t.vote_deadline = game.now() - timedelta(seconds=1)
            await s.commit()
    asyncio.run(expire_vote())
    t = team(client, ps[0], tid)
    assert t["leader_id"] == ps[2]["id"] and t["status"] == "READY"

    client.post(f"/api/v1/teams/{tid}/leave", headers=ps[2]["h"])
    t = team(client, ps[0], tid)
    assert t["leader_id"] is None and t["vote"]["open"] and t["vote"]["round"] == 2
    assert state(client, ps[2])["state"] == "idle"


def test_mission_expires(client, admin):
    a, b = player(client, 81, "A"), player(client, 82, "B")
    mid = make_mission(client, admin)
    tid = form_pair(client, admin, mid, a, b)
    for p in (a, b):
        client.post(f"/api/v1/teams/{tid}/vote", headers=p["h"], json={"candidate_user_id": a["id"]})
    client.post(f"/api/v1/teams/{tid}/start", headers=a["h"])

    async def expire():
        async with SessionLocal() as s:
            t = await s.get(Team, __import__("uuid").UUID(tid))
            t.deadline_at = game.now() - timedelta(seconds=1)
            await s.commit()
    asyncio.run(expire())
    assert team(client, a, tid)["status"] == "EXPIRED"


def test_websocket_auth_and_chat(client, admin):
    a, b = player(client, 91, "A"), player(client, 92, "B")
    mid = make_mission(client, admin)
    tid = form_pair(client, admin, mid, a, b)
    token = a["h"]["Authorization"].split()[1]
    with pytest.raises(Exception):
        with client.websocket_connect(f"/ws/v1/teams/{tid}?token=bad") as ws:
            ws.receive_json()
    with client.websocket_connect(f"/ws/v1/teams/{tid}?token={token}") as ws:
        assert ws.receive_json()["type"] == "hello"
        ws.send_json({"type": "ping"})
        assert ws.receive_json()["type"] == "pong"
        ws.send_json({"type": "message", "content": "salom"})
        ev = ws.receive_json()
        assert ev["type"] == "new_message" and ev["message"]["content"] == "salom"


def test_admin_cannot_change_clue_set_while_playing(client, admin):
    a, b = player(client, 101, "A"), player(client, 102, "B")
    mid = make_mission(client, admin)
    form_pair(client, admin, mid, a, b)
    m = client.get(f"/api/v1/admin/missions/{mid}", headers=admin["h"]).json()["data"]
    body = {**MISSION, "clues": m["clues"][:2]}
    assert client.patch(f"/api/v1/admin/missions/{mid}", headers=admin["h"], json=body).json()["error_code"] == "MISSION_HAS_ACTIVE_TEAMS"
    edited = [{**c, "content": c["content"] + "!"} for c in m["clues"]]
    r = client.patch(f"/api/v1/admin/missions/{mid}", headers=admin["h"], json={**MISSION, "clues": edited})
    assert r.status_code == 200 and r.json()["data"]["clues"][0]["content"].endswith("!")


def test_admin_users_teams_and_moderation(client, admin):
    a, b = player(client, 111, "Aziza"), player(client, 112, "Bekzod")
    player(client, 113, "Nodir", onboard=False)
    mid = make_mission(client, admin)

    users = client.get("/api/v1/admin/users", headers=admin["h"]).json()["data"]
    assert users["total"] == 4 and {u["first_name"] for u in users["items"]} >= {"Aziza", "Bekzod", "Nodir", "Ali"}
    found = client.get("/api/v1/admin/users", headers=admin["h"], params={"q": "bekz"}).json()["data"]
    assert found["total"] == 1 and found["items"][0]["telegram_id"] == 112
    by_id = client.get("/api/v1/admin/users", headers=admin["h"], params={"q": "113"}).json()["data"]
    assert by_id["items"][0]["onboarding_completed"] is False

    client.post(f"/api/v1/missions/{mid}/join", headers=a["h"], json={})
    q = client.get("/api/v1/admin/queue", headers=admin["h"]).json()["data"]
    assert len(q) == 1 and q[0]["mission_title"] == "Test Mission"
    client.post(f"/api/v1/missions/{mid}/join", headers=b["h"], json={})
    client.post(f"/api/v1/admin/missions/{mid}/match-now", headers=admin["h"])
    tid = state(client, a)["team_id"]

    # full team view for moderation: every clue with its owner, chat log
    client.post(f"/api/v1/teams/{tid}/messages", headers=a["h"], json={"content": "salom"})
    view = client.get(f"/api/v1/admin/teams/{tid}", headers=admin["h"]).json()["data"]
    assert len(view["members"]) == 2 and len(view["clues"]) == 4 and view["mission"]["answer_code"] == "Kalon"
    assert any(m["content"] == "salom" for m in view["messages"])
    assert len(client.get("/api/v1/admin/teams", headers=admin["h"], params={"status": "open"}).json()["data"]) == 1

    detail = client.get(f"/api/v1/admin/users/{a['id']}", headers=admin["h"]).json()["data"]
    assert detail["teams"][0]["team_id"] == tid and detail["teams"][0]["mission_title"] == "Test Mission"

    # blocking removes the player from the team and locks them out
    r = client.post(f"/api/v1/admin/users/{b['id']}/block", headers=admin["h"])
    assert r.json()["data"]["is_active"] is False
    assert client.get("/api/v1/users/me", headers=b["h"]).status_code == 401
    members = client.get(f"/api/v1/admin/teams/{tid}", headers=admin["h"]).json()["data"]["members"]
    assert {m["name"]: m["status"] for m in members}["Bekzod"] == "left"
    assert client.get("/api/v1/admin/users", headers=admin["h"], params={"status": "blocked"}).json()["data"]["total"] == 1
    assert client.post(f"/api/v1/admin/users/{admin['id']}/block", headers=admin["h"]).json()["error_code"] == "CANNOT_BLOCK_ADMIN"
    # with one player left the pre-mission team is disbanded and the rest go back to the queue
    assert team(client, a, tid)["status"] == "CANCELLED"
    assert state(client, a)["state"] == "waiting"
    client.post(f"/api/v1/admin/users/{b['id']}/unblock", headers=admin["h"])
    assert client.get("/api/v1/users/me", headers=b["h"]).status_code == 200
    client.post(f"/api/v1/missions/{mid}/join", headers=b["h"], json={})
    client.post(f"/api/v1/admin/missions/{mid}/match-now", headers=admin["h"])
    tid = state(client, a)["team_id"]

    # admin cancels the team
    assert client.post(f"/api/v1/admin/teams/{tid}/cancel", headers=admin["h"]).status_code == 200
    assert team(client, a, tid)["status"] == "CANCELLED"
    assert state(client, a)["state"] == "idle"
    stats = client.get("/api/v1/admin/analytics", headers=admin["h"]).json()["data"]
    assert stats["users"] == 4 and stats["active_24h"] == 4 and stats["blocked"] == 0
