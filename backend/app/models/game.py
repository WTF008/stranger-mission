"""Missions, queue, teams, clues, chat, submissions, achievements (TZ sections 4, 5, 7)."""
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin, utcnow

# ---- status vocabularies -------------------------------------------------
MISSION_DRAFT, MISSION_PUBLISHED, MISSION_CLOSED = "draft", "published", "closed"

QUEUE_WAITING, QUEUE_MATCHED, QUEUE_LEFT = "waiting", "matched", "left"

TEAM_LEADER_VOTING = "LEADER_VOTING"
TEAM_READY = "READY"
TEAM_ACTIVE = "MISSION_ACTIVE"
TEAM_SUBMITTED = "SUBMITTED"
TEAM_COMPLETED = "COMPLETED"
TEAM_FAILED = "FAILED"
TEAM_EXPIRED = "EXPIRED"
TEAM_CANCELLED = "CANCELLED"
TEAM_OPEN_STATUSES = (TEAM_LEADER_VOTING, TEAM_READY, TEAM_ACTIVE, TEAM_SUBMITTED)

MEMBER_ACTIVE, MEMBER_LEFT, MEMBER_DONE = "active", "left", "done"

SUB_PENDING, SUB_APPROVED, SUB_REJECTED = "pending", "approved", "rejected"


class Mission(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "missions"

    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(30), default="adventure")
    difficulty: Mapped[str] = mapped_column(String(20), default="medium")
    city: Mapped[str] = mapped_column(String(50), default="bukhara")
    location_name: Mapped[str] = mapped_column(String(200), default="")
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    min_team_size: Mapped[int] = mapped_column(Integer, default=2)
    optimal_team_size: Mapped[int] = mapped_column(Integer, default=4)
    max_team_size: Mapped[int] = mapped_column(Integer, default=6)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=60)
    xp_reward: Mapped[int] = mapped_column(Integer, default=100)
    verification_type: Mapped[str] = mapped_column(String(20), default="code")  # code | manual
    answer_code: Mapped[str | None] = mapped_column(String(200), nullable=True)
    max_attempts: Mapped[int] = mapped_column(Integer, default=5)
    safety_rules: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default=MISSION_DRAFT, index=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    clues: Mapped[list["MissionClue"]] = relationship(
        back_populates="mission", order_by="MissionClue.position", cascade="all, delete-orphan", lazy="selectin"
    )


class MissionClue(UUIDMixin, Base):
    """Clue template: one per role (TZ v1.1, section 8)."""

    __tablename__ = "mission_clues"

    mission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(50))
    clue_type: Mapped[str] = mapped_column(String(30), default="text")
    content: Mapped[str] = mapped_column(Text)
    position: Mapped[int] = mapped_column(Integer, default=0)

    mission: Mapped[Mission] = relationship(back_populates="clues")


class MissionParticipant(UUIDMixin, Base):
    """Matching queue entry."""

    __tablename__ = "mission_participants"
    __table_args__ = (
        # one waiting queue entry per user across all missions
        Index("uq_queue_one_waiting_per_user", "user_id", unique=True,
              postgresql_where=text("status = 'waiting'"), sqlite_where=text("status = 'waiting'")),
    )

    mission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(20), default=QUEUE_WAITING)
    preferred_team_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    team_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)


class Team(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "teams"

    mission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), index=True)
    leader_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default=TEAM_LEADER_VOTING, index=True)
    vote_deadline: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    vote_round: Mapped[int] = mapped_column(Integer, default=1)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deadline_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    mission: Mapped[Mission] = relationship(lazy="selectin")
    members: Mapped[list["TeamMember"]] = relationship(
        back_populates="team", order_by="TeamMember.queue_joined_at", lazy="selectin"
    )


class TeamMember(UUIDMixin, Base):
    __tablename__ = "team_members"
    __table_args__ = (
        UniqueConstraint("team_id", "user_id"),
        # a user can be an active member of only one team at a time
        Index("uq_team_member_one_active", "user_id", unique=True,
              postgresql_where=text("status = 'active'"), sqlite_where=text("status = 'active'")),
    )

    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(50), default="Agent")
    status: Mapped[str] = mapped_column(String(20), default=MEMBER_ACTIVE)
    is_ready: Mapped[bool] = mapped_column(Boolean, default=False)
    queue_joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    team: Mapped[Team] = relationship(back_populates="members")
    user: Mapped["User"] = relationship(lazy="selectin")  # noqa: F821


class TeamMemberClue(UUIDMixin, Base):
    __tablename__ = "team_member_clues"
    __table_args__ = (UniqueConstraint("team_id", "clue_id"),)

    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"), index=True)
    team_member_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("team_members.id", ondelete="CASCADE"))
    clue_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("mission_clues.id", ondelete="CASCADE"))
    is_revealed: Mapped[bool] = mapped_column(Boolean, default=False)
    revealed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    clue: Mapped[MissionClue] = relationship(lazy="selectin")


class TeamLeaderVote(UUIDMixin, Base):
    __tablename__ = "team_leader_votes"
    __table_args__ = (UniqueConstraint("team_id", "voter_id", "round"),)

    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"), index=True)
    voter_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    candidate_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    round: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class TeamMessage(UUIDMixin, Base):
    __tablename__ = "team_messages"

    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    kind: Mapped[str] = mapped_column(String(20), default="text")  # text | system
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class Submission(UUIDMixin, Base):
    __tablename__ = "submissions"

    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"), index=True)
    submitted_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    answer: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default=SUB_PENDING, index=True)
    review_comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    team: Mapped[Team] = relationship(lazy="selectin")


class Achievement(UUIDMixin, Base):
    __tablename__ = "achievements"
    __table_args__ = (UniqueConstraint("user_id", "code"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(40))
    awarded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
