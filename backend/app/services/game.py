"""Core game flow: queue -> matching -> leader vote -> ready -> mission -> submission -> XP.

Every public function commits its own transaction and then broadcasts Team Room events,
so callers (REST, WebSocket, admin) share exactly the same rules.
"""
from __future__ import annotations

import json
import random
import re
import uuid
from collections import Counter
from datetime import datetime, timedelta, timezone
from statistics import median

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import AppError
from app.models import (
    Achievement, Mission, MissionParticipant, Submission, Team, TeamLeaderVote, TeamMember,
    TeamMemberClue, TeamMessage, User, UserPenalty,
)
from app.models.game import (
    MEMBER_ACTIVE, MEMBER_DONE, MEMBER_LEFT, MISSION_PUBLISHED, QUEUE_LEFT, QUEUE_MATCHED,
    QUEUE_WAITING, SUB_APPROVED, SUB_PENDING, SUB_REJECTED, TEAM_ACTIVE, TEAM_CANCELLED,
    TEAM_COMPLETED, TEAM_EXPIRED, TEAM_FAILED, TEAM_LEADER_VOTING, TEAM_OPEN_STATUSES, TEAM_READY,
    TEAM_SUBMITTED,
)
from app.services.levels import level_for_xp
from app.services.realtime import hub
from bot.notify import notify

settings = get_settings()
QUEUE_TTL = timedelta(hours=2)


def now() -> datetime:
    return datetime.now(timezone.utc)


def aware(dt: datetime | None) -> datetime | None:
    """SQLite returns naive datetimes in tests; PostgreSQL returns aware ones."""
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _sys(team_id: uuid.UUID, key: str, **params) -> TeamMessage:
    return TeamMessage(team_id=team_id, kind="system", content=json.dumps({"key": key, "params": params}, ensure_ascii=False))


def _recipients(members: list[TeamMember]) -> list[tuple[int, str]]:
    out = []
    for m in members:
        if m.status == MEMBER_ACTIVE and m.user is not None:
            out.append((m.user.telegram_id, m.user.profile.language if m.user.profile else "uz"))
    return out


async def load_team(session: AsyncSession, team_id: uuid.UUID) -> Team | None:
    res = await session.execute(
        select(Team).where(Team.id == team_id).execution_options(populate_existing=True)
    )
    return res.scalar_one_or_none()


async def lock_team(session: AsyncSession, team_id: uuid.UUID) -> Team:
    """Row-lock the team until commit and refresh it in place, so concurrent requests
    (polling, WebSocket-triggered refetches, two votes) cannot apply the same transition twice."""
    res = await session.execute(
        select(Team).where(Team.id == team_id).with_for_update().execution_options(populate_existing=True)
    )
    return res.scalar_one()


def active_members(team: Team) -> list[TeamMember]:
    return [m for m in team.members if m.status == MEMBER_ACTIVE]


def member_of(team: Team, user_id: uuid.UUID) -> TeamMember | None:
    return next((m for m in team.members if m.user_id == user_id), None)


def require_active_member(team: Team, user: User) -> TeamMember:
    m = member_of(team, user.id)
    if m is None or m.status != MEMBER_ACTIVE:
        raise AppError(403, "NOT_TEAM_MEMBER", "You are not an active member of this team")
    return m


# ---------------------------------------------------------------- queue

async def active_membership(session: AsyncSession, user_id: uuid.UUID) -> TeamMember | None:
    res = await session.execute(
        select(TeamMember).where(TeamMember.user_id == user_id, TeamMember.status == MEMBER_ACTIVE)
    )
    return res.scalar_one_or_none()


async def waiting_entry(session: AsyncSession, user_id: uuid.UUID) -> MissionParticipant | None:
    res = await session.execute(
        select(MissionParticipant).where(
            MissionParticipant.user_id == user_id, MissionParticipant.status == QUEUE_WAITING
        )
    )
    return res.scalar_one_or_none()


async def queue_info(session: AsyncSession, mission: Mission, entry: MissionParticipant) -> dict:
    count = (await session.execute(
        select(func.count()).select_from(MissionParticipant).where(
            MissionParticipant.mission_id == mission.id, MissionParticipant.status == QUEUE_WAITING
        )
    )).scalar_one()
    waited = int((now() - aware(entry.joined_at)).total_seconds())
    return {
        "mission_id": str(mission.id),
        "mission_title": mission.title,
        "queue_status": "waiting",
        "current_participants": count,
        "required_minimum": mission.min_team_size,
        "optimal": mission.optimal_team_size,
        "maximum": mission.max_team_size,
        "preferred_team_size": entry.preferred_team_size,
        "waited_seconds": max(0, waited),
        "fallback_after_seconds": settings.match_wait_seconds,
    }


async def user_state(session: AsyncSession, user: User) -> dict:
    """What the player is doing right now. Polling this also drives fallback matching."""
    m = await active_membership(session, user.id)
    if m is not None:
        team = await load_team(session, m.team_id)
        await refresh_team(session, team)
        if team.status in TEAM_OPEN_STATUSES:
            return {"state": "in_team", "team_id": str(team.id)}
    entry = await waiting_entry(session, user.id)
    if entry is not None:
        if now() - aware(entry.joined_at) > QUEUE_TTL:
            entry.status = QUEUE_LEFT
            await session.commit()
            return {"state": "idle"}
        await try_match(session, entry.mission_id)
        m = await active_membership(session, user.id)
        if m is not None:
            return {"state": "in_team", "team_id": str(m.team_id)}
        mission = await session.get(Mission, entry.mission_id)
        return {"state": "waiting", "queue": await queue_info(session, mission, entry)}
    return {"state": "idle"}


async def join_queue(session: AsyncSession, user: User, mission_id: uuid.UUID, preferred: int | None) -> dict:
    if not (user.profile and user.profile.onboarding_completed):
        raise AppError(403, "ONBOARDING_REQUIRED", "Complete onboarding (18+ and profile) first")
    until = aware(user.blacklisted_until)
    if until is not None and until > now():
        raise AppError(403, "BLACKLISTED", f"Blacklisted until {until.isoformat()}")
    mission = await session.get(Mission, mission_id)
    if mission is None or mission.status != MISSION_PUBLISHED:
        raise AppError(404, "MISSION_NOT_FOUND", "Mission not found")
    if await active_membership(session, user.id):
        raise AppError(409, "ALREADY_IN_TEAM", "You already have an active team")
    existing = await waiting_entry(session, user.id)
    if existing is not None:
        if existing.mission_id == mission.id:
            return await user_state(session, user)
        raise AppError(409, "ALREADY_IN_QUEUE", "You are already waiting for another mission")
    if preferred is not None:
        preferred = max(mission.min_team_size, min(mission.max_team_size, preferred))
    session.add(MissionParticipant(mission_id=mission.id, user_id=user.id, preferred_team_size=preferred))
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise AppError(409, "ALREADY_IN_QUEUE", "You are already in a queue")
    await try_match(session, mission.id)
    return await user_state(session, user)


async def leave_queue(session: AsyncSession, user: User) -> None:
    entry = await waiting_entry(session, user.id)
    if entry is not None:
        entry.status = QUEUE_LEFT
        await session.commit()


# ---------------------------------------------------------------- matching

def _jaccard(a: set[str], b: set[str]) -> float:
    return len(a & b) / len(a | b) if a | b else 0.0


def pick_group(entries: list[MissionParticipant], users: dict[uuid.UUID, User],
               history: dict[uuid.UUID, set[uuid.UUID]], size: int, ref: datetime) -> list[MissionParticipant]:
    """Greedy group builder using the TZ weights (section 5):
    not played together 30%, interest match 20%, interest diversity 30%, waiting time 20%."""
    pool = sorted(entries, key=lambda e: aware(e.joined_at))
    group = [pool.pop(0)]  # the longest-waiting player always gets a team first
    max_wait = max((ref - aware(e.joined_at)).total_seconds() for e in entries) or 1.0

    def interests(e: MissionParticipant) -> set[str]:
        u = users[e.user_id]
        return set(u.profile.interests or []) if u.profile else set()

    while len(group) < size and pool:
        g_users = {e.user_id for e in group}
        g_interests = set().union(*(interests(e) for e in group))

        def score(c: MissionParticipant) -> float:
            fresh = 1.0 if not any(history.get(c.user_id, set()) & history.get(u, set()) for u in g_users) else 0.0
            ci = interests(c)
            match = sum(_jaccard(ci, interests(e)) for e in group) / len(group)
            diversity = len(ci - g_interests) / len(ci) if ci else 0.0
            wait = (ref - aware(c.joined_at)).total_seconds() / max_wait
            return 30 * fresh + 20 * match + 30 * diversity + 20 * wait

        best = max(pool, key=score)
        pool.remove(best)
        group.append(best)
    return group


async def try_match(session: AsyncSession, mission_id: uuid.UUID, force: bool = False) -> list[Team]:
    """Atomic per mission: the mission row is locked while teams are formed."""
    mission = (await session.execute(
        select(Mission).where(Mission.id == mission_id).with_for_update()
    )).scalar_one_or_none()
    if mission is None:
        return []
    entries = list((await session.execute(
        select(MissionParticipant).where(
            MissionParticipant.mission_id == mission_id, MissionParticipant.status == QUEUE_WAITING
        ).order_by(MissionParticipant.joined_at)
    )).scalars())
    ref = now()
    for e in entries:
        if ref - aware(e.joined_at) > QUEUE_TTL:
            e.status = QUEUE_LEFT  # stale entry: the player is most likely gone
    entries = [e for e in entries if e.status == QUEUE_WAITING]
    lo, hi = mission.min_team_size, mission.max_team_size
    if len(entries) < lo:
        await session.commit()  # release the lock
        return []

    user_ids = [e.user_id for e in entries]
    users = {u.id: u for u in (await session.execute(select(User).where(User.id.in_(user_ids)))).scalars()}
    history: dict[uuid.UUID, set[uuid.UUID]] = {}
    for team_id, uid in (await session.execute(
        select(TeamMember.team_id, TeamMember.user_id).where(TeamMember.user_id.in_(user_ids))
    )).all():
        history.setdefault(uid, set()).add(team_id)

    prefs = [e.preferred_team_size for e in entries if e.preferred_team_size]
    target = int(round(median(prefs))) if prefs else mission.optimal_team_size
    target = max(lo, min(hi, target))

    formed: list[Team] = []
    while len(entries) >= target:
        group = pick_group(entries, users, history, target, ref)
        formed.append(await _form_team(session, mission, group))
        entries = [e for e in entries if e not in group]
    if entries and len(entries) >= lo:
        oldest_wait = (ref - aware(entries[0].joined_at)).total_seconds()
        if force or oldest_wait >= settings.match_wait_seconds:
            group = pick_group(entries, users, history, min(len(entries), hi), ref)
            formed.append(await _form_team(session, mission, group))
    await session.commit()

    for team in formed:
        team = await load_team(session, team.id)
        notify(_recipients(team.members), "n_team_formed", mission=mission.title, count=len(team.members))
    return formed


async def _form_team(session: AsyncSession, mission: Mission, group: list[MissionParticipant]) -> Team:
    team = Team(
        mission_id=mission.id, status=TEAM_LEADER_VOTING, vote_round=1,
        vote_deadline=now() + timedelta(seconds=settings.leader_vote_seconds),
    )
    session.add(team)
    await session.flush()
    members = []
    for e in group:
        m = TeamMember(team_id=team.id, user_id=e.user_id, queue_joined_at=aware(e.joined_at), role="")
        session.add(m)
        members.append(m)
        e.status = QUEUE_MATCHED
        e.team_id = team.id
    await session.flush()

    # Every clue goes to exactly one member; with fewer members some hold several clues.
    shuffled = random.sample(members, len(members))
    for i, clue in enumerate(mission.clues):
        owner = shuffled[i % len(shuffled)]
        session.add(TeamMemberClue(team_id=team.id, team_member_id=owner.id, clue_id=clue.id))
        if not owner.role:
            owner.role = clue.role
    for m in members:
        if not m.role:
            m.role = "Agent"
    session.add(_sys(team.id, "team_formed", count=len(members)))
    await session.flush()
    return team


# ---------------------------------------------------------------- lifecycle

async def refresh_team(session: AsyncSession, team: Team) -> None:
    """Lazy time-based transitions: vote deadline, mission deadline, empty team."""
    events: list[dict] = []
    t = now()
    if team.status not in TEAM_OPEN_STATUSES:
        return
    vote_due = team.leader_id is None and team.vote_deadline is not None
    time_due = team.status == TEAM_ACTIVE and team.deadline_at and t >= aware(team.deadline_at)
    if not (vote_due or time_due or not active_members(team)):
        return
    team = await lock_team(session, team.id)  # re-check everything under the lock
    actives = active_members(team)
    if team.status in TEAM_OPEN_STATUSES and not actives:
        team.status = TEAM_CANCELLED
        events.append({"type": "progress_updated"})
    elif team.status in TEAM_OPEN_STATUSES and team.leader_id is None and team.vote_deadline is not None:
        votes = await _round_votes(session, team)
        voters = {v.voter_id for v in votes} & {m.user_id for m in actives}
        if t >= aware(team.vote_deadline) or len(voters) >= len(actives):
            await _resolve_vote(session, team, votes)
            events.append({"type": "leader_elected", "leader_id": str(team.leader_id)})
    if team.status == TEAM_ACTIVE and team.deadline_at and t >= aware(team.deadline_at):
        team.status = TEAM_EXPIRED
        team.completed_at = t
        session.add(_sys(team.id, "mission_expired"))
        notify(_recipients(team.members), "n_expired", mission=team.mission.title)
        _finalize_members(team)
        events.append({"type": "progress_updated"})
    if events:
        await session.commit()
        for ev in events:
            await hub.broadcast(team.id, ev)


async def _round_votes(session: AsyncSession, team: Team) -> list[TeamLeaderVote]:
    return list((await session.execute(
        select(TeamLeaderVote).where(TeamLeaderVote.team_id == team.id, TeamLeaderVote.round == team.vote_round)
    )).scalars())


async def _resolve_vote(session: AsyncSession, team: Team, votes: list[TeamLeaderVote]) -> None:
    actives = active_members(team)
    by_user = {m.user_id: m for m in actives}
    counts = Counter(v.candidate_id for v in votes if v.candidate_id in by_user and v.voter_id in by_user)
    if counts:
        top = max(counts.values())
        tied = [uid for uid, c in counts.items() if c == top]
    else:
        tied = list(by_user)
    # Tie or no votes: the candidate who joined the queue first (TZ 5.1).
    winner = min(tied, key=lambda uid: aware(by_user[uid].queue_joined_at))
    team.leader_id = winner
    team.vote_deadline = None
    if team.status == TEAM_LEADER_VOTING:
        team.status = TEAM_READY
    session.add(_sys(team.id, "leader_elected", name=by_user[winner].user.first_name))


def _finalize_members(team: Team) -> None:
    for m in team.members:
        if m.status == MEMBER_ACTIVE:
            m.status = MEMBER_DONE


async def vote(session: AsyncSession, user: User, team: Team, candidate_id: uuid.UUID) -> None:
    team = await lock_team(session, team.id)
    require_active_member(team, user)
    if team.status not in TEAM_OPEN_STATUSES or team.leader_id is not None or team.vote_deadline is None:
        raise AppError(409, "VOTE_CLOSED", "Leader vote is not open")
    cand = member_of(team, candidate_id)
    if cand is None or cand.status != MEMBER_ACTIVE:
        raise AppError(400, "INVALID_CANDIDATE", "Candidate is not an active team member")
    existing = (await session.execute(
        select(TeamLeaderVote).where(
            TeamLeaderVote.team_id == team.id, TeamLeaderVote.voter_id == user.id,
            TeamLeaderVote.round == team.vote_round,
        )
    )).scalar_one_or_none()
    if existing is not None:
        raise AppError(409, "ALREADY_VOTED", "You have already voted")
    session.add(TeamLeaderVote(team_id=team.id, voter_id=user.id, candidate_id=candidate_id, round=team.vote_round))
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise AppError(409, "ALREADY_VOTED", "You have already voted")
    await hub.broadcast(team.id, {"type": "leader_vote_updated"})
    team = await load_team(session, team.id)
    await refresh_team(session, team)


async def set_ready(session: AsyncSession, user: User, team: Team) -> None:
    team = await lock_team(session, team.id)
    m = require_active_member(team, user)
    if team.status != TEAM_READY:
        raise AppError(409, "WRONG_STATE", "Team is not waiting for readiness")
    m.is_ready = True
    await session.flush()
    if all(x.is_ready for x in active_members(team)):
        await _start(session, team)
    else:
        await session.commit()
        await hub.broadcast(team.id, {"type": "progress_updated"})


async def start(session: AsyncSession, user: User, team: Team) -> None:
    team = await lock_team(session, team.id)
    require_active_member(team, user)
    if team.status != TEAM_READY:
        raise AppError(409, "WRONG_STATE", "Mission cannot be started now")
    if team.leader_id != user.id:
        raise AppError(403, "LEADER_ONLY", "Only the Team Leader can start the mission")
    await _start(session, team)


async def _start(session: AsyncSession, team: Team) -> None:
    t = now()
    team.status = TEAM_ACTIVE
    team.started_at = t
    team.deadline_at = t + timedelta(minutes=team.mission.duration_minutes)
    session.add(_sys(team.id, "mission_started", minutes=team.mission.duration_minutes))
    await session.commit()
    await hub.broadcast(team.id, {"type": "mission_started"})
    notify(_recipients(team.members), "n_mission_started", mission=team.mission.title,
           minutes=team.mission.duration_minutes)


async def reveal_clue(session: AsyncSession, user: User, team: Team, member_clue_id: uuid.UUID) -> None:
    team = await lock_team(session, team.id)
    m = require_active_member(team, user)
    if team.status not in (TEAM_ACTIVE, TEAM_SUBMITTED):
        raise AppError(409, "WRONG_STATE", "Clues can be shared only during the mission")
    mc = await session.get(TeamMemberClue, member_clue_id)
    if mc is None or mc.team_id != team.id or mc.team_member_id != m.id:
        raise AppError(403, "NOT_YOUR_CLUE", "This clue does not belong to you")
    if not mc.is_revealed:
        mc.is_revealed = True
        mc.revealed_at = now()
        session.add(_sys(team.id, "clue_revealed", name=user.first_name, role=mc.clue.role, content=mc.clue.content))
        await session.commit()
        await hub.broadcast(team.id, {"type": "clue_revealed"})


async def post_message(session: AsyncSession, user: User, team: Team, content: str) -> dict:
    require_active_member(team, user)
    content = (content or "").strip()
    if not content:
        raise AppError(400, "EMPTY_MESSAGE", "Message is empty")
    if len(content) > 1000:
        raise AppError(400, "MESSAGE_TOO_LONG", "Message is too long")
    msg = TeamMessage(team_id=team.id, user_id=user.id, kind="text", content=content)
    session.add(msg)
    await session.commit()
    data = serialize_message(msg, {user.id: user})
    await hub.broadcast(team.id, {"type": "new_message", "message": data})
    return data


def normalize_answer(s: str) -> str:
    return re.sub(r"[\W_]+", "", (s or "").upper())


async def _attempts_used(session: AsyncSession, team: Team) -> int:
    return (await session.execute(
        select(func.count()).select_from(Submission).where(Submission.team_id == team.id)
    )).scalar_one()


async def submit(session: AsyncSession, user: User, team: Team, answer: str) -> dict:
    team = await lock_team(session, team.id)
    require_active_member(team, user)
    if team.status != TEAM_ACTIVE:
        raise AppError(409, "WRONG_STATE", "Answers can be submitted only during the mission")
    if team.leader_id is not None and team.leader_id != user.id:
        raise AppError(403, "LEADER_ONLY", "Only the Team Leader submits the answer")
    answer = (answer or "").strip()
    if not answer:
        raise AppError(400, "EMPTY_ANSWER", "Answer is empty")
    mission = team.mission
    sub = Submission(team_id=team.id, submitted_by=user.id, answer=answer[:2000])
    session.add(sub)
    if mission.verification_type == "code":
        if normalize_answer(answer) == normalize_answer(mission.answer_code or ""):
            sub.status = SUB_APPROVED
            sub.reviewed_at = now()
            await session.flush()
            await _complete(session, team)
            return {"status": SUB_APPROVED}
        sub.status = SUB_REJECTED
        sub.review_comment = "wrong_code"
        sub.reviewed_at = now()
        await session.flush()
        used = await _attempts_used(session, team)
        left = max(0, mission.max_attempts - used)
        session.add(_sys(team.id, "answer_wrong", attempts_left=left))
        if left == 0:
            team.status = TEAM_FAILED
            team.completed_at = now()
            session.add(_sys(team.id, "mission_failed"))
            _finalize_members(team)
        await session.commit()
        await hub.broadcast(team.id, {"type": "progress_updated"})
        return {"status": SUB_REJECTED, "attempts_left": left}
    # manual verification by admin
    team.status = TEAM_SUBMITTED
    session.add(_sys(team.id, "answer_pending"))
    await session.commit()
    await hub.broadcast(team.id, {"type": "progress_updated"})
    return {"status": SUB_PENDING}


async def review(session: AsyncSession, admin: User, submission_id: uuid.UUID, approve: bool, comment: str | None) -> None:
    sub = await session.get(Submission, submission_id)
    if sub is None:
        raise AppError(404, "SUBMISSION_NOT_FOUND", "Submission not found")
    if sub.status != SUB_PENDING:
        raise AppError(409, "ALREADY_REVIEWED", "Submission is already reviewed")
    team = await lock_team(session, sub.team_id)
    await session.refresh(sub)
    if sub.status != SUB_PENDING:
        raise AppError(409, "ALREADY_REVIEWED", "Submission is already reviewed")
    sub.reviewer_id = admin.id
    sub.reviewed_at = now()
    sub.review_comment = (comment or "").strip() or None
    if approve:
        sub.status = SUB_APPROVED
        await session.flush()
        await _complete(session, team)
        return
    sub.status = SUB_REJECTED
    if team.status == TEAM_SUBMITTED:
        team.status = TEAM_ACTIVE
    session.add(_sys(team.id, "answer_rejected", comment=sub.review_comment or ""))
    await session.commit()
    await hub.broadcast(team.id, {"type": "progress_updated"})
    notify(_recipients(team.members), "n_rejected", mission=team.mission.title, comment=sub.review_comment or "")


async def _complete(session: AsyncSession, team: Team) -> None:
    mission = team.mission
    team.status = TEAM_COMPLETED
    team.completed_at = now()
    winners = active_members(team)
    recipients = _recipients(team.members)
    first_try = (await _attempts_used(session, team)) == 1
    for m in winners:
        p = m.user.profile
        p.xp += mission.xp_reward
        p.level = level_for_xp(p.xp)
        await _award(session, m.user_id, "FIRST_MISSION")
        if first_try:
            await _award(session, m.user_id, "PERFECT_TEAM")
        if await _all_strangers(session, team, m.user_id):
            await _award(session, m.user_id, "STRANGER_FRIEND")
        if team.leader_id == m.user_id and await _led_completed(session, m.user_id) >= 4:
            await _award(session, m.user_id, "TEAM_LEADER")  # this one makes 5
    _finalize_members(team)
    session.add(_sys(team.id, "mission_completed", xp=mission.xp_reward))
    await session.commit()
    await hub.broadcast(team.id, {"type": "mission_completed", "xp": mission.xp_reward})
    notify(recipients, "n_completed", mission=mission.title, xp=mission.xp_reward)


async def _award(session: AsyncSession, user_id: uuid.UUID, code: str) -> None:
    exists = (await session.execute(
        select(Achievement.id).where(Achievement.user_id == user_id, Achievement.code == code)
    )).first()
    if not exists:
        session.add(Achievement(user_id=user_id, code=code))
        await session.flush()


async def _all_strangers(session: AsyncSession, team: Team, user_id: uuid.UUID) -> bool:
    mates = [m.user_id for m in team.members if m.user_id != user_id]
    mine = select(TeamMember.team_id).where(TeamMember.user_id == user_id, TeamMember.team_id != team.id)
    shared = (await session.execute(
        select(func.count()).select_from(TeamMember).where(
            TeamMember.team_id.in_(mine), TeamMember.user_id.in_(mates)
        )
    )).scalar_one()
    return shared == 0


async def _led_completed(session: AsyncSession, user_id: uuid.UUID) -> int:
    return (await session.execute(
        select(func.count()).select_from(Team).where(Team.leader_id == user_id, Team.status == TEAM_COMPLETED)
    )).scalar_one()


PRE_MISSION_STATUSES = (TEAM_LEADER_VOTING, TEAM_READY)


async def leave_team(session: AsyncSession, user: User, team: Team, *, reason: str = "left",
                     only_if_status: tuple[str, ...] | None = None) -> None:
    """A member leaves (reason="left"), is removed for leaving the app (reason="app_exit") or blocked."""
    team = await lock_team(session, team.id)
    if only_if_status is not None and team.status not in only_if_status:
        raise AppError(409, "WRONG_STATE", "Team is no longer in this phase")
    m = require_active_member(team, user)
    m.status = MEMBER_LEFT
    m.is_ready = False
    # The leaver's clues are opened for the team so the puzzle stays solvable.
    clues = (await session.execute(
        select(TeamMemberClue).where(TeamMemberClue.team_member_id == m.id, TeamMemberClue.is_revealed.is_(False))
    )).scalars()
    for mc in clues:
        mc.is_revealed = True
        mc.revealed_at = now()
    session.add(_sys(team.id, "member_kicked" if reason == "app_exit" else "member_left", name=user.first_name))
    remaining = [x for x in team.members if x.status == MEMBER_ACTIVE]
    requeue: list[TeamMember] = []
    if not remaining:
        team.status = TEAM_CANCELLED
        team.completed_at = now()
    elif team.status in PRE_MISSION_STATUSES and len(remaining) < team.mission.min_team_size:
        # Too few people to play: disband and put the rest back in the queue with their old place.
        team.status = TEAM_CANCELLED
        team.completed_at = now()
        session.add(_sys(team.id, "team_disbanded"))
        if team.mission.status == MISSION_PUBLISHED:
            requeue = remaining
        for x in remaining:
            old = (await session.execute(select(MissionParticipant).where(
                MissionParticipant.team_id == team.id, MissionParticipant.user_id == x.user_id))).scalars().first()
            x.status = MEMBER_DONE
            if x in requeue:
                session.add(MissionParticipant(
                    mission_id=team.mission_id, user_id=x.user_id,
                    preferred_team_size=old.preferred_team_size if old else None,
                    joined_at=aware(x.queue_joined_at) or now(),
                ))
    elif team.leader_id == user.id:
        team.leader_id = None
        team.vote_round += 1
        team.vote_deadline = now() + timedelta(seconds=settings.leader_vote_seconds)
        session.add(_sys(team.id, "leader_revote"))
    recipients = []
    for x in requeue:
        recipients.append((x.user.telegram_id, x.user.profile.language if x.user.profile else "uz"))
    mission_id, title = team.mission_id, team.mission.title
    await session.commit()
    await hub.broadcast(team.id, {"type": "member_left"})
    if requeue:
        notify(recipients, "n_requeued", mission=title)
        await try_match(session, mission_id)


async def admin_cancel(session: AsyncSession, team: Team) -> None:
    team = await lock_team(session, team.id)
    if team.status not in TEAM_OPEN_STATUSES:
        raise AppError(409, "WRONG_STATE", "Team is already finished")
    team.status = TEAM_CANCELLED
    team.completed_at = now()
    _finalize_members(team)
    session.add(_sys(team.id, "team_cancelled"))
    await session.commit()
    await hub.broadcast(team.id, {"type": "progress_updated"})


async def admin_team_view(session: AsyncSession, team: Team) -> dict:
    """Everything about a team for moderation: members, every clue with its owner, answers, chat."""
    member_clues = list((await session.execute(
        select(TeamMemberClue).where(TeamMemberClue.team_id == team.id)
    )).scalars())
    by_member = {m.id: m for m in team.members}
    subs = list((await session.execute(
        select(Submission).where(Submission.team_id == team.id).order_by(Submission.created_at.desc())
    )).scalars())
    return {
        "id": str(team.id),
        "status": team.status,
        "mission": {"id": str(team.mission.id), "title": team.mission.title,
                    "answer_code": team.mission.answer_code, "verification_type": team.mission.verification_type},
        "leader_id": str(team.leader_id) if team.leader_id else None,
        "vote_open": team.status in TEAM_OPEN_STATUSES and team.leader_id is None and team.vote_deadline is not None,
        "created_at": aware(team.created_at).isoformat(),
        "started_at": aware(team.started_at).isoformat() if team.started_at else None,
        "deadline_at": aware(team.deadline_at).isoformat() if team.deadline_at else None,
        "completed_at": aware(team.completed_at).isoformat() if team.completed_at else None,
        "members": [
            {"user_id": str(m.user_id), "name": m.user.full_name or m.user.first_name, "username": m.user.username,
             "photo_url": m.user.photo_url, "role": m.role, "status": m.status, "is_ready": m.is_ready,
             "is_leader": team.leader_id == m.user_id}
            for m in team.members
        ],
        "clues": [
            {"id": str(mc.id), "role": mc.clue.role, "content": mc.clue.content, "is_revealed": mc.is_revealed,
             "owner_name": by_member[mc.team_member_id].user.first_name if mc.team_member_id in by_member else ""}
            for mc in sorted(member_clues, key=lambda x: x.clue.position)
        ],
        "submissions": [
            {"id": str(x.id), "answer": x.answer, "status": x.status, "review_comment": x.review_comment,
             "created_at": aware(x.created_at).isoformat()}
            for x in subs
        ],
        "messages": await list_messages(session, team, limit=300),
    }


# ---------------------------------------------------------------- serialization

def serialize_message(msg: TeamMessage, users: dict[uuid.UUID, User]) -> dict:
    author = users.get(msg.user_id) if msg.user_id else None
    payload = msg.content
    if msg.kind == "system":
        try:
            payload = json.loads(msg.content)
        except ValueError:
            payload = {"key": "raw", "params": {"text": msg.content}}
    return {
        "id": str(msg.id),
        "kind": msg.kind,
        "content": payload,
        "user_id": str(msg.user_id) if msg.user_id else None,
        "author_name": author.first_name if author else None,
        "author_photo": author.photo_url if author else None,
        "created_at": aware(msg.created_at).isoformat(),
    }


async def list_messages(session: AsyncSession, team: Team, limit: int = 100) -> list[dict]:
    msgs = list((await session.execute(
        select(TeamMessage).where(TeamMessage.team_id == team.id).order_by(TeamMessage.created_at.desc()).limit(limit)
    )).scalars())
    msgs.reverse()
    users = {m.user_id: m.user for m in team.members}
    return [serialize_message(m, users) for m in msgs]


def mission_public(m: Mission) -> dict:
    return {
        "id": str(m.id), "title": m.title, "description": m.description, "category": m.category,
        "difficulty": m.difficulty, "city": m.city, "location_name": m.location_name,
        "latitude": m.latitude, "longitude": m.longitude,
        "min_team_size": m.min_team_size, "optimal_team_size": m.optimal_team_size,
        "max_team_size": m.max_team_size, "duration_minutes": m.duration_minutes, "xp_reward": m.xp_reward,
        "verification_type": m.verification_type, "max_attempts": m.max_attempts,
        "safety_rules": m.safety_rules, "status": m.status, "roles": [c.role for c in m.clues],
    }


async def team_detail(session: AsyncSession, team: Team, viewer: User) -> dict:
    me = member_of(team, viewer.id)
    started = team.status in (TEAM_ACTIVE, TEAM_SUBMITTED, TEAM_COMPLETED, TEAM_FAILED, TEAM_EXPIRED)
    vote_open = team.status in TEAM_OPEN_STATUSES and team.leader_id is None and team.vote_deadline is not None
    votes = await _round_votes(session, team) if vote_open else []
    counts = Counter(str(v.candidate_id) for v in votes)
    my_vote = next((str(v.candidate_id) for v in votes if v.voter_id == viewer.id), None)

    member_clues = list((await session.execute(
        select(TeamMemberClue).where(TeamMemberClue.team_id == team.id)
    )).scalars())
    by_member = {m.id: m for m in team.members}
    my_clues, revealed = [], []
    for mc in sorted(member_clues, key=lambda x: x.clue.position):
        owner = by_member.get(mc.team_member_id)
        if me is not None and mc.team_member_id == me.id:
            my_clues.append({
                "id": str(mc.id), "role": mc.clue.role, "clue_type": mc.clue.clue_type,
                "content": mc.clue.content if started else None, "is_revealed": mc.is_revealed,
            })
        elif mc.is_revealed and started:
            revealed.append({
                "id": str(mc.id), "role": mc.clue.role, "content": mc.clue.content,
                "owner_name": owner.user.first_name if owner else "",
            })

    subs = list((await session.execute(
        select(Submission).where(Submission.team_id == team.id).order_by(Submission.created_at.desc()).limit(10)
    )).scalars())
    used = len(subs) if len(subs) < 10 else await _attempts_used(session, team)
    is_member = me is not None and me.status == MEMBER_ACTIVE
    my_penalty = None
    if me is not None and me.status == MEMBER_LEFT:
        pn = (await session.execute(select(UserPenalty).where(
            UserPenalty.team_id == team.id, UserPenalty.user_id == viewer.id))).scalars().first()
        if pn is not None:
            my_penalty = {"action": pn.action, "xp_delta": pn.xp_delta}
    return {
        "id": str(team.id),
        "status": team.status,
        "mission": mission_public(team.mission),
        "leader_id": str(team.leader_id) if team.leader_id else None,
        "vote": {
            "open": vote_open,
            "deadline": aware(team.vote_deadline).isoformat() if team.vote_deadline else None,
            "round": team.vote_round,
            "my_vote": my_vote,
            "counts": dict(counts),
            "voters": len(votes),
        },
        "members": [
            {
                "user_id": str(m.user_id), "first_name": m.user.first_name, "full_name": m.user.full_name,
                "photo_url": m.user.photo_url, "role": m.role, "is_ready": m.is_ready, "status": m.status,
                "is_leader": team.leader_id == m.user_id, "is_me": m.user_id == viewer.id,
            }
            for m in team.members
        ],
        "my_role": me.role if me else None,
        "is_member": is_member,
        "my_status": me.status if me else None,
        "my_penalty": my_penalty,
        "started_at": aware(team.started_at).isoformat() if team.started_at else None,
        "deadline_at": aware(team.deadline_at).isoformat() if team.deadline_at else None,
        "completed_at": aware(team.completed_at).isoformat() if team.completed_at else None,
        "server_time": now().isoformat(),
        "my_clues": my_clues,
        "revealed_clues": revealed,
        "submissions": [
            {"id": str(s.id), "answer": s.answer, "status": s.status,
             "review_comment": s.review_comment, "created_at": aware(s.created_at).isoformat()}
            for s in subs
        ],
        "attempts_left": max(0, team.mission.max_attempts - used) if team.mission.verification_type == "code" else None,
        "can_submit": is_member and team.status == TEAM_ACTIVE and (team.leader_id in (None, viewer.id)),
    }


async def user_stats(session: AsyncSession, user: User) -> dict:
    completed = (await session.execute(
        select(func.count()).select_from(TeamMember).join(Team, Team.id == TeamMember.team_id).where(
            TeamMember.user_id == user.id, Team.status == TEAM_COMPLETED
        )
    )).scalar_one()
    teams = (await session.execute(
        select(func.count()).select_from(TeamMember).where(TeamMember.user_id == user.id)
    )).scalar_one()
    badges = [a.code for a in (await session.execute(
        select(Achievement).where(Achievement.user_id == user.id).order_by(Achievement.awarded_at)
    )).scalars()]
    return {"missions_completed": completed, "teams": teams, "badges": badges}
