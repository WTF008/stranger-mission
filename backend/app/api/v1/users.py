from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import current_user
from app.core.database import get_session
from app.core.errors import AppError, ok
from app.models import User
from app.schemas.user import CITIES, INTERESTS, ProfileUpdateIn
from app.services import game
from app.services.users import serialize_user

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me")
async def get_me(user: User = Depends(current_user)):
    return ok(serialize_user(user))


@router.patch("/me")
async def update_me(body: ProfileUpdateIn, user: User = Depends(current_user),
                    session: AsyncSession = Depends(get_session)):
    # current_user and this handler share one session (FastAPI caches get_session per request)
    p = user.profile
    fields = body.model_fields_set

    if "age_confirmed" in fields:
        if body.age_confirmed is False and p.age_confirmed_at is not None:
            raise AppError(400, "AGE_CONFIRMATION_LOCKED", "Age confirmation cannot be withdrawn here")
        if body.age_confirmed and p.age_confirmed_at is None:
            p.age_confirmed_at = datetime.now(timezone.utc)
    if "city" in fields:
        p.city = body.city
    if "bio" in fields:
        p.bio = body.bio or None
    if "interests" in fields and body.interests is not None:
        p.interests = body.interests
    if "language" in fields and body.language:
        p.language = body.language

    # Onboarding is complete once the 18+ confirmation, city and at least one interest are present.
    p.onboarding_completed = bool(p.age_confirmed_at and p.city and p.interests)
    await session.commit()
    return ok(serialize_user(user), "Profile updated")


@router.get("/options")
async def profile_options():
    return ok({"cities": sorted(CITIES), "interests": sorted(INTERESTS)})


@router.get("/me/stats")
async def my_stats(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return ok(await game.user_stats(session, user))
