import logging

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.types import BotCommand, MenuButtonWebApp, WebAppInfo

from app.core.config import get_settings
from bot.handlers import router
from bot.texts import t

log = logging.getLogger("bot")
settings = get_settings()

WEBHOOK_PATH = "/bot/webhook"


def create_bot() -> tuple[Bot, Dispatcher]:
    bot = Bot(settings.bot_token, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher()
    dp.include_router(router)
    return bot, dp


async def configure_bot(bot: Bot, dp: Dispatcher, use_webhook: bool) -> dict:
    """Commands (uz/ru/en), Mini App menu button and webhook. Returns bot info."""
    for lang in ("uz", "ru", "en"):
        cmds = [
            BotCommand(command="start", description=t(lang, "cmd_start")),
            BotCommand(command="app", description=t(lang, "cmd_app")),
            BotCommand(command="help", description=t(lang, "cmd_help")),
        ]
        await bot.set_my_commands(cmds, language_code=None if lang == "uz" else lang)

    if settings.webapp_url.startswith("https://"):
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(text=t("uz", "menu_button"), web_app=WebAppInfo(url=settings.webapp_url))
        )
    else:
        log.warning("WEBAPP_URL is not an https URL; Mini App button is disabled")

    if use_webhook:
        if not settings.api_base_url:
            log.warning("PUBLIC_API_URL / RENDER_EXTERNAL_URL is not set; webhook not registered")
        else:
            await bot.set_webhook(
                url=f"{settings.api_base_url}{WEBHOOK_PATH}",
                secret_token=settings.webhook_secret or None,
                allowed_updates=dp.resolve_used_update_types(),
                drop_pending_updates=False,
            )
            log.info("Webhook set to %s%s", settings.api_base_url, WEBHOOK_PATH)

    me = await bot.get_me()
    return {"username": me.username, "id": me.id}
