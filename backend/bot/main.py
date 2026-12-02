"""Local development: run the bot with long polling.

    cd backend && python -m bot.main

In production the bot runs inside the FastAPI process via webhook (see app/main.py),
because the Render free plan has no background workers.
"""
import asyncio
import logging

from app.core.config import get_settings
from bot.setup import configure_bot, create_bot


async def main() -> None:
    logging.basicConfig(level=logging.INFO)
    settings = get_settings()
    if not settings.bot_token:
        raise SystemExit("BOT_TOKEN is not set (see backend/.env.example)")
    bot, dp = create_bot()
    await bot.delete_webhook(drop_pending_updates=False)
    info = await configure_bot(bot, dp, use_webhook=False)
    logging.info("Polling as @%s", info["username"])
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
