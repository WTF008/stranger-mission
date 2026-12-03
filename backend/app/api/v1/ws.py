import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.errors import AppError
from app.core.security import decode_token
from app.models import User
from app.services import game
from app.services.discipline import presence
from app.services.realtime import hub

router = APIRouter()


@router.websocket("/ws/v1/teams/{team_id}")
async def team_socket(ws: WebSocket, team_id: uuid.UUID, token: str = ""):
    # Browsers cannot set headers on WebSockets, so the access token comes as a query parameter.
    try:
        user_id = decode_token(token, "access")
    except AppError:
        await ws.close(code=4401)
        return
    async with SessionLocal() as session:
        user = (await session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        team = await game.load_team(session, team_id)
        if user is None or team is None or game.member_of(team, user.id) is None:
            await ws.close(code=4403)
            return
    await ws.accept()
    hub.add(team_id, ws)
    try:
        await ws.send_json({"type": "hello"})
        while True:
            data = await ws.receive_json()
            kind = data.get("type") if isinstance(data, dict) else None
            if kind == "ping":
                await ws.send_json({"type": "pong"})
            elif kind == "message":
                async with SessionLocal() as session:
                    user = await session.get(User, user_id)
                    team = await game.load_team(session, team_id)
                    try:
                        await game.post_message(session, user, team, str(data.get("content", "")))
                    except AppError as e:
                        await ws.send_json({"type": "error", "error_code": e.error_code})
    except (WebSocketDisconnect, RuntimeError, ValueError):
        pass
    finally:
        hub.remove(team_id, ws)


@router.websocket("/ws/v1/presence")
async def presence_socket(ws: WebSocket, token: str = ""):
    """Open while the Mini App is on screen. Messages: away / back / ping."""
    try:
        user_id = decode_token(token, "access")
    except AppError:
        await ws.close(code=4401)
        return
    async with SessionLocal() as session:
        user = (await session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None or not user.is_active:
            await ws.close(code=4403)
            return
    await ws.accept()
    cid = presence.connect(user_id)
    try:
        await ws.send_json({"type": "hello"})
        while True:
            data = await ws.receive_json()
            kind = data.get("type") if isinstance(data, dict) else None
            if kind == "ping":
                await ws.send_json({"type": "pong"})
            elif kind in ("away", "back"):
                presence.set_away(user_id, cid, kind == "away")
    except (WebSocketDisconnect, RuntimeError, ValueError):
        pass
    finally:
        presence.disconnect(user_id, cid)
