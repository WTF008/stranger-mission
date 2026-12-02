import uuid
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.schemas.user import CITIES

CATEGORIES = ("adventure", "mystery", "creative", "social", "knowledge", "business")
DIFFICULTIES = ("easy", "medium", "hard")


class JoinIn(BaseModel):
    preferred_team_size: int | None = Field(default=None, ge=2, le=6)


class VoteIn(BaseModel):
    candidate_user_id: uuid.UUID


class MessageIn(BaseModel):
    content: str = Field(min_length=1, max_length=1000)


class SubmissionIn(BaseModel):
    answer: str = Field(min_length=1, max_length=2000)


class ClueIn(BaseModel):
    id: uuid.UUID | None = None
    role: str = Field(min_length=1, max_length=50)
    content: str = Field(min_length=1, max_length=2000)
    clue_type: str = "text"


class MissionIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=5000)
    category: Literal["adventure", "mystery", "creative", "social", "knowledge", "business"] = "adventure"
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    city: str = "bukhara"
    location_name: str = Field(default="", max_length=200)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    min_team_size: int = Field(default=2, ge=2, le=6)
    optimal_team_size: int = Field(default=4, ge=2, le=6)
    max_team_size: int = Field(default=6, ge=2, le=6)
    duration_minutes: int = Field(default=60, ge=10, le=600)
    xp_reward: int = Field(default=100, ge=0, le=10000)
    verification_type: Literal["code", "manual"] = "code"
    answer_code: str | None = Field(default=None, max_length=200)
    max_attempts: int = Field(default=5, ge=1, le=20)
    safety_rules: str = Field(default="", max_length=3000)
    clues: list[ClueIn] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def _check(self):
        if self.city not in CITIES:
            raise ValueError("unknown city")
        if not (self.min_team_size <= self.optimal_team_size <= self.max_team_size):
            raise ValueError("team sizes must satisfy min <= optimal <= max")
        if self.verification_type == "code" and not (self.answer_code or "").strip():
            raise ValueError("answer_code is required for code verification")
        return self


class ReviewIn(BaseModel):
    comment: str | None = Field(default=None, max_length=1000)
