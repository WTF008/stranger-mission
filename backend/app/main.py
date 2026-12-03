import asyncio
import hmac
import logging
from contextlib import asynccontextmanager

from aiogram.types import Update
from fastapi import FastAPI, Header, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin, auth, missions, teams, users, ws
from app.core.config import get_settings
from app.core.errors import AppError, ok, register_error_handlers
from app.services import discipline

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("app")
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.bot = None
    app.state.dp = None
    app.state.bot_info = None
    if settings.bot_token:
        from bot.setup import configure_bot, create_bot

        from bot.notify import set_bot

        bot, dp = create_bot()
        app.state.bot, app.state.dp = bot, dp
        set_bot(bot)
        try:
            app.state.bot_info = await configure_bot(bot, dp, use_webhook=bool(settings.api_base_url))
            log.info("Bot ready: @%s", app.state.bot_info["username"])
        except Exception:  # keep the API alive even if Telegram is unreachable or the token is wrong
            log.exception("Bot configuration failed")
    else:
        log.warning("BOT_TOKEN is not set: Telegram login and the bot are disabled")
    matcher = asyncio.create_task(_matcher_loop()) if settings.is_prod else None
    yield
    discipline.shutting_down = True  # connections dropping on shutdown are not exits
    if matcher:
        matcher.cancel()
    if app.state.bot is not None:
        await app.state.bot.session.close()


async def _matcher_loop():
    """Every 30 s: form fallback teams for players who closed the app while waiting."""
    from sqlalchemy import distinct, select

    from app.core.database import SessionLocal
    from app.models import MissionParticipant
    from app.services.game import try_match

    while True:
        await asyncio.sleep(30)
        try:
            async with SessionLocal() as session:
                ids = (await session.execute(
                    select(distinct(MissionParticipant.mission_id)).where(MissionParticipant.status == "waiting")
                )).scalars().all()
                for mission_id in ids:
                    await try_match(session, mission_id)
        except Exception:
            log.exception("matcher loop failed")


app = FastAPI(title="STRANGER MISSION API", version="0.1.0", lifespan=lifespan,
              docs_url=None if settings.is_prod else "/docs", redoc_url=None)
register_error_handlers(app)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(users.router, prefix="/api/v1")
app.include_router(missions.router, prefix="/api/v1")
app.include_router(teams.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(ws.router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.get("/api/v1/meta")
async def meta(request: Request):
    info = request.app.state.bot_info or {}
    return ok({"bot_username": info.get("username"), "webapp_url": settings.webapp_url or None})


@app.post("/bot/webhook")
async def bot_webhook(request: Request, x_telegram_bot_api_secret_token: str | None = Header(default=None)):
    bot, dp = request.app.state.bot, request.app.state.dp
    if bot is None or dp is None:
        raise AppError(503, "BOT_NOT_CONFIGURED", "Bot is not configured")
    if settings.is_prod and not settings.webhook_secret:
        raise AppError(503, "WEBHOOK_SECRET_MISSING", "WEBHOOK_SECRET must be set in prod")
    if settings.webhook_secret and not hmac.compare_digest(x_telegram_bot_api_secret_token or "", settings.webhook_secret):
        raise AppError(403, "FORBIDDEN", "Invalid webhook secret")
    update = Update.model_validate(await request.json(), context={"bot": bot})
    await dp.feed_update(bot, update)
    return {"ok": True}
