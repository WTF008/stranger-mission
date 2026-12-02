import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import current_user
from app.core.database import get_session
from app.core.errors import AppError, ok
from app.models import Mission, User
from app.models.game import MISSION_PUBLISHED
from app.schemas.game import JoinIn
from app.services import game

router = APIRouter(prefix="/missions", tags=["missions"])


@router.get("")
async def list_missions(category: str | None = Query(default=None), _: User = Depends(current_user),
                        session: AsyncSession = Depends(get_session)):
    q = select(Mission).where(Mission.status == MISSION_PUBLISHED).order_by(Mission.published_at.desc())
    if category:
        q = q.where(Mission.category == category)
    missions = (await session.execute(q)).scalars().all()
    return ok([game.mission_public(m) for m in missions])


@router.get("/me/state")
async def my_state(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return ok(await game.user_state(session, user))


@router.delete("/queue")
async def leave_queue(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    await game.leave_queue(session, user)
    return ok(None, "You left the queue")


@router.get("/{mission_id}")
async def get_mission(mission_id: uuid.UUID, _: User = Depends(current_user),
                      session: AsyncSession = Depends(get_session)):
    m = await session.get(Mission, mission_id)
    if m is None or m.status != MISSION_PUBLISHED:
        raise AppError(404, "MISSION_NOT_FOUND", "Mission not found")
    return ok(game.mission_public(m))


@router.post("/{mission_id}/join")
async def join(mission_id: uuid.UUID, body: JoinIn, user: User = Depends(current_user),
               session: AsyncSession = Depends(get_session)):
    return ok(await game.join_queue(session, user, mission_id, body.preferred_team_size), "You joined the mission queue")


@router.delete("/{mission_id}/leave")
async def leave(mission_id: uuid.UUID, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    await game.leave_queue(session, user)
    return ok(None, "You left the queue")
