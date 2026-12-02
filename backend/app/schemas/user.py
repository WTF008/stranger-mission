from typing import Literal

from pydantic import BaseModel, Field, field_validator

INTERESTS = {
    "adventure", "mystery", "creative", "social", "knowledge", "business",
    "photography", "technology", "history", "sport", "music", "art", "games", "travel",
}
CITIES = {"bukhara", "tashkent", "samarkand", "navoi", "khiva", "other"}


class ProfileUpdateIn(BaseModel):
    city: str | None = Field(default=None, max_length=100)
    bio: str | None = Field(default=None, max_length=300)
    interests: list[str] | None = Field(default=None, max_length=8)
    language: Literal["uz", "ru", "en"] | None = None
    age_confirmed: bool | None = None

    @field_validator("city")
    @classmethod
    def _city(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip().lower()
        if v not in CITIES:
            raise ValueError("unknown city")
        return v

    @field_validator("interests")
    @classmethod
    def _interests(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return v
        cleaned = list(dict.fromkeys(i.strip().lower() for i in v if i.strip()))
        bad = [i for i in cleaned if i not in INTERESTS]
        if bad:
            raise ValueError(f"unknown interests: {', '.join(bad)}")
        return cleaned

    @field_validator("bio")
    @classmethod
    def _bio(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else v
