from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.telegram import TelegramUser
from app.models import User, UserProfile
from app.services.discipline import status_of
from app.services.levels import level_info

SUPPORTED_LANGS = ("uz", "ru", "en")


def pick_language(code: str | None) -> str:
    code = (code or "").lower()[:2]
    return code if code in SUPPORTED_LANGS else "uz"


async def upsert_telegram_user(session: AsyncSession, tg: TelegramUser) -> User:
    user = (await session.execute(select(User).where(User.telegram_id == tg.id))).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if user is None:
        user = User(telegram_id=tg.id)
        session.add(user)
        user.profile = UserProfile(language=pick_language(tg.language_code), interests=[])
    user.username = tg.username
    user.first_name = tg.first_name
    user.last_name = tg.last_name
    user.full_name = tg.full_name
    user.language_code = tg.language_code
    user.photo_url = tg.photo_url
    user.is_premium = tg.is_premium
    user.last_login_at = now
    await session.commit()
    return user


def serialize_user(user: User) -> dict:
    p = user.profile
    return {
        "id": str(user.id),
        "telegram_id": user.telegram_id,
        "username": user.username,
        "first_name": user.first_name,
        "full_name": user.full_name,
        "photo_url": user.photo_url,
        "city": p.city,
        "bio": p.bio,
        "interests": list(p.interests or []),
        "language": p.language,
        "age_confirmed": p.age_confirmed_at is not None,
        "onboarding_completed": p.onboarding_completed,
        "xp": p.xp,
        "is_admin": user.telegram_id in get_settings().admin_ids,
        "discipline": status_of(user),
        **level_info(p.xp),
    }
