from html import escape

from aiogram import Router
from aiogram.filters import Command, CommandStart
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, Message, WebAppInfo
from sqlalchemy import select

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.models import User
from app.services.users import pick_language
from bot.texts import t

router = Router(name="main")
settings = get_settings()


async def user_language(message: Message) -> str:
    tg_user = message.from_user
    if tg_user is None:
        return "uz"
    try:
        async with SessionLocal() as session:
            user = (await session.execute(select(User).where(User.telegram_id == tg_user.id))).scalar_one_or_none()
            if user is not None and user.profile is not None:
                return user.profile.language
    except Exception:  # DB problems must not break the bot reply
        pass
    return pick_language(tg_user.language_code)


def app_keyboard(lang: str) -> InlineKeyboardMarkup | None:
    if not settings.webapp_url.startswith("https://"):
        return None
    return InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text=t(lang, "open_app"), web_app=WebAppInfo(url=settings.webapp_url))]]
    )


@router.message(CommandStart())
async def cmd_start(message: Message) -> None:
    lang = await user_language(message)
    name = escape(message.from_user.first_name if message.from_user else "")
    kb = app_keyboard(lang)
    text = t(lang, "welcome", name=name)
    if kb is None:
        text += "\n\n" + t(lang, "no_webapp")
    await message.answer(text, reply_markup=kb)


@router.message(Command("app"))
async def cmd_app(message: Message) -> None:
    lang = await user_language(message)
    kb = app_keyboard(lang)
    await message.answer(t(lang, "open_app") if kb else t(lang, "no_webapp"), reply_markup=kb)


@router.message(Command("help"))
async def cmd_help(message: Message) -> None:
    lang = await user_language(message)
    await message.answer(t(lang, "help"), reply_markup=app_keyboard(lang))


@router.message(Command("myid"))
async def cmd_myid(message: Message) -> None:
    lang = await user_language(message)
    await message.answer(t(lang, "myid", id=message.from_user.id if message.from_user else "?"))
