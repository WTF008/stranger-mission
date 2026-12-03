import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import current_user
from app.core.config import get_settings
from app.core.database import get_session
from app.core.errors import AppError, ok
from app.models import (
    Achievement, Mission, MissionClue, MissionParticipant, Submission, Team, TeamMember, User, UserPenalty, UserProfile,
)
from app.models.game import (
    MISSION_CLOSED, MISSION_DRAFT, MISSION_PUBLISHED, QUEUE_WAITING, SUB_PENDING, TEAM_COMPLETED,
    TEAM_OPEN_STATUSES,
)
from app.schemas.game import MissionIn, ReviewIn
from app.services import discipline, game

router = APIRouter(prefix="/admin", tags=["admin"])
settings = get_settings()


async def admin_user(user: User = Depends(current_user)) -> User:
    if user.telegram_id not in settings.admin_ids:
        raise AppError(403, "ADMIN_ONLY", "Admin access required")
    return user


def mission_admin(m: Mission, queue: int = 0, open_teams: int = 0) -> dict:
    return {
        **game.mission_public(m),
        "answer_code": m.answer_code,
        "published_at": m.published_at.isoformat() if m.published_at else None,
        "clues": [{"id": str(c.id), "role": c.role, "content": c.content, "clue_type": c.clue_type} for c in m.clues],
        "queue_count": queue,
        "open_teams": open_teams,
    }


async def _counts(session: AsyncSession, mission_id: uuid.UUID) -> tuple[int, int]:
    q = (await session.execute(select(func.count()).select_from(MissionParticipant).where(
        MissionParticipant.mission_id == mission_id, MissionParticipant.status == QUEUE_WAITING))).scalar_one()
    t = (await session.execute(select(func.count()).select_from(Team).where(
        Team.mission_id == mission_id, Team.status.in_(TEAM_OPEN_STATUSES)))).scalar_one()
    return q, t


async def _mission(session: AsyncSession, mission_id: uuid.UUID) -> Mission:
    m = (await session.execute(
        select(Mission).where(Mission.id == mission_id).execution_options(populate_existing=True)
    )).scalar_one_or_none()
    if m is None:
        raise AppError(404, "MISSION_NOT_FOUND", "Mission not found")
    return m


def _apply(m: Mission, body: MissionIn) -> None:
    for field in ("title", "description", "category", "difficulty", "city", "location_name", "latitude",
                  "longitude", "min_team_size", "optimal_team_size", "max_team_size", "duration_minutes",
                  "xp_reward", "verification_type", "max_attempts", "safety_rules"):
        setattr(m, field, getattr(body, field))
    m.answer_code = (body.answer_code or "").strip() or None


@router.get("/missions")
async def list_missions(_: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    missions = (await session.execute(select(Mission).order_by(Mission.created_at.desc()))).scalars().all()
    out = []
    for m in missions:
        out.append(mission_admin(m, *(await _counts(session, m.id))))
    return ok(out)


@router.post("/missions")
async def create_mission(body: MissionIn, admin: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    m = Mission(status=MISSION_DRAFT, created_by=admin.id)
    _apply(m, body)
    m.clues = [MissionClue(role=c.role.strip(), content=c.content.strip(), clue_type=c.clue_type, position=i)
               for i, c in enumerate(body.clues)]
    session.add(m)
    await session.commit()
    return ok(mission_admin(await _mission(session, m.id)), "Mission created")


@router.get("/missions/{mission_id}")
async def get_mission(mission_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    m = await _mission(session, mission_id)
    return ok(mission_admin(m, *(await _counts(session, m.id))))


@router.patch("/missions/{mission_id}")
async def update_mission(mission_id: uuid.UUID, body: MissionIn, _: User = Depends(admin_user),
                         session: AsyncSession = Depends(get_session)):
    m = await _mission(session, mission_id)
    _, open_teams = await _counts(session, m.id)
    current = {c.id: c for c in m.clues}
    incoming_ids = {c.id for c in body.clues if c.id}
    if open_teams and (incoming_ids != set(current) or any(c.id is None for c in body.clues)):
        raise AppError(409, "MISSION_HAS_ACTIVE_TEAMS",
                       "Clues cannot be added or removed while teams are playing; texts can still be edited")
    _apply(m, body)
    keep = []
    for i, c in enumerate(body.clues):
        if c.id and c.id in current:
            obj = current[c.id]
            obj.role, obj.content, obj.clue_type, obj.position = c.role.strip(), c.content.strip(), c.clue_type, i
        else:
            obj = MissionClue(role=c.role.strip(), content=c.content.strip(), clue_type=c.clue_type, position=i)
        keep.append(obj)
    m.clues = keep
    await session.commit()
    m = await _mission(session, mission_id)
    return ok(mission_admin(m, *(await _counts(session, m.id))), "Mission updated")


@router.post("/missions/{mission_id}/publish")
async def publish(mission_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    m = await _mission(session, mission_id)
    if not m.clues:
        raise AppError(400, "NO_CLUES", "Add at least one clue before publishing")
    m.status = MISSION_PUBLISHED
    m.published_at = m.published_at or datetime.now(timezone.utc)
    await session.commit()
    return ok(mission_admin(m, *(await _counts(session, m.id))), "Mission published")


@router.post("/missions/{mission_id}/close")
async def close(mission_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    m = await _mission(session, mission_id)
    m.status = MISSION_CLOSED
    # people still waiting for a closed mission leave the queue
    for e in (await session.execute(select(MissionParticipant).where(
            MissionParticipant.mission_id == m.id, MissionParticipant.status == QUEUE_WAITING))).scalars():
        e.status = "left"
    await session.commit()
    return ok(mission_admin(m, *(await _counts(session, m.id))), "Mission closed")


@router.get("/missions/{mission_id}/queue")
async def queue(mission_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(
        select(MissionParticipant, User).join(User, User.id == MissionParticipant.user_id).where(
            MissionParticipant.mission_id == mission_id, MissionParticipant.status == QUEUE_WAITING
        ).order_by(MissionParticipant.joined_at)
    )).all()
    return ok([{"user_id": str(u.id), "name": u.full_name or u.first_name, "username": u.username,
                "preferred_team_size": e.preferred_team_size, "joined_at": game.aware(e.joined_at).isoformat()}
               for e, u in rows])


@router.post("/missions/{mission_id}/match-now")
async def match_now(mission_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    m = await _mission(session, mission_id)
    q, _t = await _counts(session, m.id)
    if q < m.min_team_size:
        raise AppError(409, "NOT_ENOUGH_PLAYERS", f"At least {m.min_team_size} players must be waiting")
    teams = await game.try_match(session, m.id, force=True)
    return ok({"teams_formed": len(teams)}, f"{len(teams)} team(s) formed")


@router.get("/teams")
async def teams(mission_id: uuid.UUID | None = Query(default=None), status: str = Query(default="all"),
                _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    q = select(Team).order_by(Team.created_at.desc()).limit(100)
    if mission_id:
        q = q.where(Team.mission_id == mission_id)
    if status == "open":
        q = q.where(Team.status.in_(TEAM_OPEN_STATUSES))
    elif status == "finished":
        q = q.where(Team.status.not_in(TEAM_OPEN_STATUSES))
    out = []
    for t in (await session.execute(q)).scalars():
        out.append({
            "id": str(t.id), "status": t.status, "mission_title": t.mission.title,
            "created_at": game.aware(t.created_at).isoformat(),
            "leader_id": str(t.leader_id) if t.leader_id else None,
            "mission_id": str(t.mission_id),
            "members": [{"user_id": str(m.user_id), "name": m.user.first_name, "role": m.role, "status": m.status}
                        for m in t.members],
        })
    return ok(out)


@router.get("/submissions")
async def submissions(status: str = Query(default=SUB_PENDING), _: User = Depends(admin_user),
                      session: AsyncSession = Depends(get_session)):
    subs = (await session.execute(
        select(Submission).where(Submission.status == status).order_by(Submission.created_at.desc()).limit(100)
    )).scalars().all()
    out = []
    for s in subs:
        team = await game.load_team(session, s.team_id)
        out.append({
            "id": str(s.id), "answer": s.answer, "status": s.status, "review_comment": s.review_comment,
            "created_at": game.aware(s.created_at).isoformat(), "team_id": str(team.id),
            "mission_title": team.mission.title, "team_status": team.status,
            "members": [m.user.first_name for m in team.members],
        })
    return ok(out)


@router.post("/submissions/{submission_id}/approve")
async def approve(submission_id: uuid.UUID, body: ReviewIn, admin: User = Depends(admin_user),
                  session: AsyncSession = Depends(get_session)):
    await game.review(session, admin, submission_id, True, body.comment)
    return ok(None, "Submission approved")


@router.post("/submissions/{submission_id}/reject")
async def reject(submission_id: uuid.UUID, body: ReviewIn, admin: User = Depends(admin_user),
                 session: AsyncSession = Depends(get_session)):
    await game.review(session, admin, submission_id, False, body.comment)
    return ok(None, "Submission rejected")


@router.get("/teams/{team_id}")
async def team_detail(team_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    team = await game.load_team(session, team_id)
    if team is None:
        raise AppError(404, "TEAM_NOT_FOUND", "Team not found")
    await game.refresh_team(session, team)
    return ok(await game.admin_team_view(session, await game.load_team(session, team_id)))


@router.post("/teams/{team_id}/cancel")
async def cancel_team(team_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    team = await game.load_team(session, team_id)
    if team is None:
        raise AppError(404, "TEAM_NOT_FOUND", "Team not found")
    await game.admin_cancel(session, team)
    return ok(None, "Team cancelled")


# ---------------------------------------------------------------- users

def user_row(u: User) -> dict:
    p = u.profile
    return {
        "id": str(u.id), "telegram_id": u.telegram_id, "first_name": u.first_name, "full_name": u.full_name,
        "username": u.username, "photo_url": u.photo_url, "language_code": u.language_code,
        "is_active": u.is_active, "is_admin": u.telegram_id in settings.admin_ids,
        "city": p.city if p else None, "language": p.language if p else None,
        "interests": list(p.interests or []) if p else [], "bio": p.bio if p else None,
        "xp": p.xp if p else 0, "level": p.level if p else 1,
        "age_confirmed": bool(p and p.age_confirmed_at), "onboarding_completed": bool(p and p.onboarding_completed),
        "created_at": game.aware(u.created_at).isoformat(),
        "last_login_at": game.aware(u.last_login_at).isoformat() if u.last_login_at else None,
        "block_reason": u.block_reason,
        "discipline": discipline.status_of(u),
    }


@router.get("/users")
async def users(q: str = Query(default="", max_length=100), status: str = Query(default="all"),
                limit: int = Query(default=50, ge=1, le=200), offset: int = Query(default=0, ge=0),
                _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    stmt = select(User)
    if q.strip():
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(
            func.lower(User.first_name).like(like), func.lower(User.full_name).like(like),
            func.lower(func.coalesce(User.username, "")).like(like), cast(User.telegram_id, String).like(like),
        ))
    if status == "active":
        stmt = stmt.where(User.is_active.is_(True))
    elif status == "blocked":
        stmt = stmt.where(User.is_active.is_(False))
    elif status == "blacklisted":
        stmt = stmt.where(User.blacklisted_until > game.now())
    elif status == "penalized":
        stmt = stmt.where(User.penalty_count > 0)
    total = (await session.execute(select(func.count()).select_from(stmt.subquery()))).scalar_one()
    rows = (await session.execute(stmt.order_by(User.created_at.desc()).limit(limit).offset(offset))).scalars().all()
    return ok({"total": total, "items": [user_row(u) for u in rows]})


@router.get("/users/{user_id}")
async def user_detail(user_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    u = await session.get(User, user_id)
    if u is None:
        raise AppError(404, "USER_NOT_FOUND", "User not found")
    history = (await session.execute(
        select(TeamMember, Team, Mission).join(Team, Team.id == TeamMember.team_id)
        .join(Mission, Mission.id == Team.mission_id).where(TeamMember.user_id == u.id)
        .order_by(Team.created_at.desc()).limit(50)
    )).all()
    badges = [a.code for a in (await session.execute(
        select(Achievement).where(Achievement.user_id == u.id).order_by(Achievement.awarded_at))).scalars()]
    waiting = (await session.execute(
        select(MissionParticipant, Mission).join(Mission, Mission.id == MissionParticipant.mission_id).where(
            MissionParticipant.user_id == u.id, MissionParticipant.status == QUEUE_WAITING)
    )).first()
    penalties = (await session.execute(
        select(UserPenalty, Team, Mission).outerjoin(Team, Team.id == UserPenalty.team_id)
        .outerjoin(Mission, Mission.id == Team.mission_id).where(UserPenalty.user_id == u.id)
        .order_by(UserPenalty.created_at.desc()).limit(50)
    )).all()
    return ok({
        **user_row(u),
        "penalties": [{"id": str(pn.id), "kind": pn.kind, "action": pn.action, "xp_delta": pn.xp_delta,
                       "team_id": str(t.id) if t else None, "mission_title": m.title if m else None,
                       "created_at": game.aware(pn.created_at).isoformat()} for pn, t, m in penalties],
        "badges": badges,
        "waiting_for": waiting[1].title if waiting else None,
        "teams": [{"team_id": str(t.id), "mission_title": m.title, "status": t.status, "role": tm.role,
                   "member_status": tm.status, "is_leader": t.leader_id == u.id,
                   "created_at": game.aware(t.created_at).isoformat()} for tm, t, m in history],
    })


@router.post("/users/{user_id}/block")
async def block_user(user_id: uuid.UUID, admin: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    u = await session.get(User, user_id)
    if u is None:
        raise AppError(404, "USER_NOT_FOUND", "User not found")
    if u.id == admin.id or u.telegram_id in settings.admin_ids:
        raise AppError(400, "CANNOT_BLOCK_ADMIN", "Admins cannot be blocked here")
    u.is_active = False
    u.block_reason = "admin"
    await session.commit()
    # a blocked user leaves the queue and their active team
    await game.leave_queue(session, u)
    m = await game.active_membership(session, u.id)
    if m is not None:
        await game.leave_team(session, u, await game.load_team(session, m.team_id))
    return ok(user_row(u), "User blocked")


@router.post("/users/{user_id}/unblock")
async def unblock_user(user_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    u = await session.get(User, user_id)
    if u is None:
        raise AppError(404, "USER_NOT_FOUND", "User not found")
    u.is_active = True
    if u.block_reason == "auto":  # a fresh start, otherwise the next blacklist blocks again at once
        u.blacklist_count = 0
        u.exit_strikes = 0
    u.block_reason = None
    u.blacklisted_until = None
    await session.commit()
    return ok(user_row(u), "User unblocked")


@router.post("/users/{user_id}/unblacklist")
async def unblacklist_user(user_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    u = await session.get(User, user_id)
    if u is None:
        raise AppError(404, "USER_NOT_FOUND", "User not found")
    u.blacklisted_until = None
    await session.commit()
    return ok(user_row(u), "Removed from blacklist")


@router.post("/users/{user_id}/reset-penalties")
async def reset_penalties(user_id: uuid.UUID, _: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    u = await session.get(User, user_id)
    if u is None:
        raise AppError(404, "USER_NOT_FOUND", "User not found")
    u.exit_strikes = 0
    u.blacklist_count = 0
    u.blacklisted_until = None
    await session.commit()
    return ok(user_row(u), "Warnings reset")


@router.get("/queue")
async def all_queue(_: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(
        select(MissionParticipant, User, Mission).join(User, User.id == MissionParticipant.user_id)
        .join(Mission, Mission.id == MissionParticipant.mission_id)
        .where(MissionParticipant.status == QUEUE_WAITING).order_by(MissionParticipant.joined_at)
    )).all()
    return ok([{"user_id": str(u.id), "name": u.full_name or u.first_name, "username": u.username,
                "mission_id": str(m.id), "mission_title": m.title, "preferred_team_size": e.preferred_team_size,
                "joined_at": game.aware(e.joined_at).isoformat()} for e, u, m in rows])


@router.get("/analytics")
async def analytics(_: User = Depends(admin_user), session: AsyncSession = Depends(get_session)):
    async def count(model, *where):
        return (await session.execute(select(func.count()).select_from(model).where(*where))).scalar_one()
    day_ago = datetime.now(timezone.utc) - timedelta(days=1)
    return ok({
        "users": await count(User),
        "active_24h": await count(User, User.last_login_at >= day_ago),
        "new_24h": await count(User, User.created_at >= day_ago),
        "blocked": await count(User, User.is_active.is_(False)),
        "blacklisted": await count(User, User.blacklisted_until > game.now()),
        "penalties_24h": await count(UserPenalty, UserPenalty.created_at >= game.now() - timedelta(hours=24)),
        "onboarded": await count(UserProfile, UserProfile.onboarding_completed.is_(True)),
        "published_missions": await count(Mission, Mission.status == MISSION_PUBLISHED),
        "waiting": await count(MissionParticipant, MissionParticipant.status == QUEUE_WAITING),
        "open_teams": await count(Team, Team.status.in_(TEAM_OPEN_STATUSES)),
        "completed_teams": await count(Team, Team.status == TEAM_COMPLETED),
        "pending_submissions": await count(Submission, Submission.status == SUB_PENDING),
    })
