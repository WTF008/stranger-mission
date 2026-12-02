import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import current_user
from app.core.config import get_settings
from app.core.database import get_session
from app.core.errors import AppError, ok
from app.models import Team, User
from app.schemas.game import MessageIn, SubmissionIn, VoteIn
from app.services import game

router = APIRouter(prefix="/teams", tags=["teams"])
settings = get_settings()


async def _team_for(session: AsyncSession, team_id: uuid.UUID, user: User) -> Team:
    team = await game.load_team(session, team_id)
    if team is None:
        raise AppError(404, "TEAM_NOT_FOUND", "Team not found")
    if game.member_of(team, user.id) is None and user.telegram_id not in settings.admin_ids:
        raise AppError(403, "NOT_TEAM_MEMBER", "You are not a member of this team")
    await game.refresh_team(session, team)
    return team


@router.get("/me")
async def my_team(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    m = await game.active_membership(session, user.id)
    if m is None:
        return ok(None)
    team = await _team_for(session, m.team_id, user)
    return ok(await game.team_detail(session, team, user))


@router.get("/{team_id}")
async def get_team(team_id: uuid.UUID, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    team = await _team_for(session, team_id, user)
    return ok(await game.team_detail(session, team, user))


@router.post("/{team_id}/vote")
async def vote(team_id: uuid.UUID, body: VoteIn, user: User = Depends(current_user),
               session: AsyncSession = Depends(get_session)):
    team = await _team_for(session, team_id, user)
    await game.vote(session, user, team, body.candidate_user_id)
    return ok(await game.team_detail(session, await game.load_team(session, team_id), user), "Vote accepted")


@router.post("/{team_id}/ready")
async def ready(team_id: uuid.UUID, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    team = await _team_for(session, team_id, user)
    await game.set_ready(session, user, team)
    return ok(await game.team_detail(session, await game.load_team(session, team_id), user))


@router.post("/{team_id}/start")
async def start(team_id: uuid.UUID, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    team = await _team_for(session, team_id, user)
    await game.start(session, user, team)
    return ok(await game.team_detail(session, await game.load_team(session, team_id), user), "Mission started")


@router.post("/{team_id}/leave")
async def leave(team_id: uuid.UUID, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    team = await _team_for(session, team_id, user)
    await game.leave_team(session, user, team)
    return ok(None, "You left the team")


@router.get("/{team_id}/messages")
async def messages(team_id: uuid.UUID, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    team = await _team_for(session, team_id, user)
    return ok(await game.list_messages(session, team))


@router.post("/{team_id}/messages")
async def send_message(team_id: uuid.UUID, body: MessageIn, user: User = Depends(current_user),
                       session: AsyncSession = Depends(get_session)):
    team = await _team_for(session, team_id, user)
    return ok(await game.post_message(session, user, team, body.content))


@router.post("/{team_id}/clues/{member_clue_id}/reveal")
async def reveal(team_id: uuid.UUID, member_clue_id: uuid.UUID, user: User = Depends(current_user),
                 session: AsyncSession = Depends(get_session)):
    team = await _team_for(session, team_id, user)
    await game.reveal_clue(session, user, team, member_clue_id)
    return ok(await game.team_detail(session, await game.load_team(session, team_id), user))


@router.post("/{team_id}/submissions")
async def submit(team_id: uuid.UUID, body: SubmissionIn, user: User = Depends(current_user),
                 session: AsyncSession = Depends(get_session)):
    team = await _team_for(session, team_id, user)
    result = await game.submit(session, user, team, body.answer)
    detail = await game.team_detail(session, await game.load_team(session, team_id), user)
    return ok({"result": result, "team": detail})
