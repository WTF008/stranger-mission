"""Fire-and-forget Telegram notifications (TZ section 12). Never breaks the request flow."""
import asyncio
import logging

from aiogram import Bot
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo

from app.core.config import get_settings
from bot.texts import t

log = logging.getLogger("notify")
_bot: Bot | None = None
_tasks: set[asyncio.Task] = set()


def set_bot(bot: Bot | None) -> None:
    global _bot
    _bot = bot


def _keyboard(lang: str) -> InlineKeyboardMarkup | None:
    url = get_settings().webapp_url
    if not url.startswith("https://"):
        return None
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text=t(lang, "open_app"), web_app=WebAppInfo(url=url))]]
    )


def notify(recipients: list[tuple[int, str]], key: str, **kw) -> None:
    """recipients: (telegram_id, language) pairs."""
    if _bot is None or not recipients:
        return
    bot = _bot

    async def _send() -> None:
        for tg_id, lang in recipients:
            try:
                await bot.send_message(tg_id, t(lang, key, **kw), reply_markup=_keyboard(lang))
            except Exception as e:  # user blocked the bot, never started it, etc.
                log.info("notify %s to %s failed: %s", key, tg_id, e)

    task = asyncio.create_task(_send())
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)
