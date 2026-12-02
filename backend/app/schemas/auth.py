from pydantic import BaseModel, Field


class TelegramAuthIn(BaseModel):
    init_data: str = Field(min_length=1, max_length=8192)


class RefreshIn(BaseModel):
    refresh_token: str = Field(min_length=1)


class DevAuthIn(BaseModel):
    """Local development only (ENV=dev): log in without Telegram."""

    telegram_id: int = 100000001
    first_name: str = "Dev"
    username: str | None = "dev_user"
    language_code: str | None = "uz"
