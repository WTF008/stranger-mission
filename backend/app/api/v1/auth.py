from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import current_user
from app.core.config import get_settings
from app.core.database import get_session
from app.core.errors import AppError, ok
from app.core.security import create_tokens, decode_token
from app.core.telegram import InitDataError, TelegramUser, validate_init_data
from app.models import User
from app.schemas.auth import DevAuthIn, RefreshIn, TelegramAuthIn
from app.services.users import serialize_user, upsert_telegram_user

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


def _ensure_active(user: User) -> None:
    if not user.is_active:
        if user.block_reason == "auto":
            raise AppError(403, "USER_AUTO_BLOCKED", "Blocked after repeated blacklists")
        raise AppError(403, "USER_BLOCKED", "User is blocked")


@router.post("/telegram")
async def auth_telegram(body: TelegramAuthIn, session: AsyncSession = Depends(get_session)):
    try:
        data = validate_init_data(body.init_data, settings.bot_token, settings.init_data_max_age_seconds)
    except InitDataError as e:
        status = 503 if e.code == "BOT_NOT_CONFIGURED" else 401
        raise AppError(status, e.code, e.message)

    user = await upsert_telegram_user(session, data.user)
    _ensure_active(user)
    return ok({**create_tokens(user.id), "user": serialize_user(user)}, "Authenticated")


@router.post("/dev")
async def auth_dev(body: DevAuthIn, session: AsyncSession = Depends(get_session)):
    if settings.is_prod:
        raise AppError(404, "NOT_FOUND", "Not found")
    tg = TelegramUser(id=body.telegram_id, first_name=body.first_name, username=body.username,
                      language_code=body.language_code)
    user = await upsert_telegram_user(session, tg)
    _ensure_active(user)
    return ok({**create_tokens(user.id), "user": serialize_user(user)}, "Authenticated (dev)")


@router.get("/me")
async def me(user: User = Depends(current_user)):
    return ok(serialize_user(user))


@router.post("/refresh")
async def refresh(body: RefreshIn, session: AsyncSession = Depends(get_session)):
    user_id = decode_token(body.refresh_token, "refresh")
    user = (await session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None or not user.is_active:
        raise AppError(401, "UNAUTHORIZED", "User not found or blocked")
    return ok(create_tokens(user.id), "Token refreshed")


@router.post("/logout")
async def logout(_: User = Depends(current_user)):
    # Tokens are stateless in Sprint 1; the client drops them. A denylist comes with Redis later.
    return ok(None, "Logged out")
