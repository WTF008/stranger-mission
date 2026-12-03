"""Discipline: leaving the app before a mission starts.

The Mini App keeps one presence socket open while it is on screen and reports "away" when
it is hidden (app switched, Telegram minimised, phone locked). If a player in the leader-vote
or ready phase stays away longer than EXIT_GRACE_SECONDS, they are removed from the team and
penalised: -XP, a strike; every Nth strike is a 30-minute blacklist; the Nth blacklist blocks
the account until an admin lifts it. Players who never opened the app after the team formed
are not penalised: only an actual exit counts.

State lives in memory, like the Team Room hub (single Render instance in the pilot).
"""
from __future__ import annotations

import asyncio
import itertools
import logging
import uuid
from datetime import timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.errors import AppError
from app.models import Team, User, UserPenalty
from app.services import game
from app.services.levels import level_for_xp
from bot.notify import notify

log = logging.getLogger("discipline")
settings = get_settings()


class Presence:
    """user_id -> {connection_id: away}. A user is present if any connection is not away."""

    def __init__(self) -> None:
        self.conns: dict[uuid.UUID, dict[int, bool]] = {}
        self._ids = itertools.count(1)

    def is_present(self, user_id: uuid.UUID) -> bool:
        return any(not away for away in self.conns.get(user_id, {}).values())

    def connect(self, user_id: uuid.UUID) -> int:
        cid = next(self._ids)
        self.conns.setdefault(user_id, {})[cid] = False
        log.debug("presence connect user=%s cid=%s", user_id, cid)
        _changed(user_id, was_present=None)
        return cid

    def set_away(self, user_id: uuid.UUID, cid: int, away: bool) -> None:
        before = self.is_present(user_id)
        if cid in self.conns.get(user_id, {}):
            self.conns[user_id][cid] = away
        log.debug("presence %s user=%s cid=%s", "away" if away else "back", user_id, cid)
        _changed(user_id, was_present=before)

    def disconnect(self, user_id: uuid.UUID, cid: int) -> None:
        before = self.is_present(user_id)
        conns = self.conns.get(user_id, {})
        conns.pop(cid, None)
        if not conns:
            self.conns.pop(user_id, None)
        log.debug("presence disconnect user=%s cid=%s", user_id, cid)
        _changed(user_id, was_present=before)


presence = Presence()
_pending: dict[uuid.UUID, asyncio.Task] = {}
shutting_down = False


def _changed(user_id: uuid.UUID, was_present: bool | None) -> None:
    if presence.is_present(user_id):
        cancel_exit_check(user_id)
    elif was_present:
        schedule_exit_check(user_id)


def schedule_exit_check(user_id: uuid.UUID) -> None:
    if shutting_down or user_id in _pending:
        return
    task = asyncio.create_task(_check_later(user_id))
    _pending[user_id] = task

    def _done(t: asyncio.Task) -> None:
        if _pending.get(user_id) is t:
            _pending.pop(user_id, None)

    task.add_done_callback(_done)


def cancel_exit_check(user_id: uuid.UUID) -> None:
    task = _pending.pop(user_id, None)
    if task is not None:
        task.cancel()


async def _check_later(user_id: uuid.UUID) -> None:
    await asyncio.sleep(settings.exit_grace_seconds)
    if shutting_down or presence.is_present(user_id):
        return
    try:
        async with SessionLocal() as session:
            await penalize_exit_if_needed(session, user_id)
    except Exception:
        log.exception("exit check failed for %s", user_id)


async def penalize_exit_if_needed(session: AsyncSession, user_id: uuid.UUID) -> str | None:
    m = await game.active_membership(session, user_id)
    if m is None:
        return None
    team = await game.load_team(session, m.team_id)
    if team is None or team.status not in game.PRE_MISSION_STATUSES:
        return None
    user = await session.get(User, user_id)
    return await apply_exit_penalty(session, user, team)


async def apply_exit_penalty(session: AsyncSession, user: User, team: Team) -> str | None:
    """Remove the player from a pre-mission team and record the strike. Returns the action taken."""
    team_id, title = team.id, team.mission.title
    try:
        await game.leave_team(session, user, team, reason="app_exit", only_if_status=game.PRE_MISSION_STATUSES)
    except AppError:  # left on their own, or the mission started in the meantime
        return None
    user = await session.get(User, user.id, populate_existing=True)
    p = user.profile
    xp_loss = min(settings.exit_penalty_xp, p.xp)
    p.xp -= xp_loss
    p.level = level_for_xp(p.xp)
    user.penalty_count += 1
    user.exit_strikes += 1
    strikes = user.exit_strikes
    action = "warning"
    if user.exit_strikes >= settings.exits_per_blacklist:
        user.exit_strikes = 0
        user.blacklist_count += 1
        if user.blacklist_count >= settings.blacklists_before_block:
            action = "block"
            user.is_active = False
            user.block_reason = "auto"
            user.blacklisted_until = None
        else:
            action = "blacklist"
            user.blacklisted_until = game.now() + timedelta(minutes=settings.blacklist_minutes)
    session.add(UserPenalty(user_id=user.id, team_id=team_id, kind="app_exit", xp_delta=-xp_loss, action=action))
    await session.commit()
    log.info("exit penalty: user=%s team=%s action=%s", user.id, team_id, action)

    me = [(user.telegram_id, p.language or "uz")]
    if action == "warning":
        notify(me, "n_kicked", mission=title, xp=xp_loss, n=strikes, limit=settings.exits_per_blacklist)
    elif action == "blacklist":
        notify(me, "n_blacklisted", mission=title, xp=xp_loss, minutes=settings.blacklist_minutes)
    else:
        notify(me, "n_auto_blocked", count=user.blacklist_count)
        notify([(tg, "uz") for tg in settings.admin_ids], "n_admin_autoblock",
               name=user.full_name or user.first_name, tg_id=user.telegram_id, count=user.blacklist_count)
    return action


def blacklist_left_seconds(user: User) -> int:
    until = game.aware(user.blacklisted_until)
    if until is None:
        return 0
    return max(0, int((until - game.now()).total_seconds()))


def status_of(user: User) -> dict:
    """What the player (and admins) see about discipline."""
    return {
        "penalty_count": user.penalty_count or 0,
        "exit_strikes": user.exit_strikes or 0,
        "exits_per_blacklist": settings.exits_per_blacklist,
        "blacklist_count": user.blacklist_count or 0,
        "blacklists_before_block": settings.blacklists_before_block,
        "blacklisted_until": game.aware(user.blacklisted_until).isoformat() if blacklist_left_seconds(user) else None,
        "exit_grace_seconds": settings.exit_grace_seconds,
        "exit_penalty_xp": settings.exit_penalty_xp,
        "blacklist_minutes": settings.blacklist_minutes,
    }
