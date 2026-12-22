from datetime import datetime, timezone
import uuid

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    hashed_password: Mapped[str | None] = mapped_column(String(255), nullable=True)
    avatar_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    bio: Mapped[str | None] = mapped_column(Text, nullable=True)
    banner_style: Mapped[str | None] = mapped_column(String(64), default="sunset", nullable=True)

    token_balance: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    referral_code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    referred_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    referral_rewarded: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    oauth_provider: Mapped[str | None] = mapped_column(String(32), nullable=True)
    oauth_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    registration_ip: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    subscriptions: Mapped[list["Subscription"]] = relationship(back_populates="user")
    tracks: Mapped[list["Track"]] = relationship(back_populates="user")
    jobs: Mapped[list["GenerationJob"]] = relationship(back_populates="user")


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True, nullable=False)
    plan_code: Mapped[str] = mapped_column(String(64), default="monthly_pro", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)  # active, canceled, expired
    price_rub: Mapped[int] = mapped_column(Integer, default=399, nullable=False)
    tokens_per_period: Mapped[int] = mapped_column(Integer, default=48, nullable=False)
    robokassa_mother_inv_id: Mapped[int | None] = mapped_column(Integer, nullable=True)

    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    current_period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    auto_renew: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    canceled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship(back_populates="subscriptions")


class Payment(Base):
    __tablename__ = "payments"

    # Integer PK serves directly as Robokassa InvId (must be unique positive integer)
    inv_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True, nullable=False)
    tariff_code: Mapped[str] = mapped_column(String(64), nullable=False)
    payment_type: Mapped[str] = mapped_column(String(32), nullable=False)  # subscription, recurring_renewal, token_pack
    amount_rub: Mapped[int] = mapped_column(Integer, nullable=False)
    tokens_amount: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)  # pending, paid, failed, refunded
    provider: Mapped[str] = mapped_column(String(32), default="robokassa", nullable=False)
    is_recurring_init: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    parent_inv_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    external_payload: Mapped[str | None] = mapped_column(Text, nullable=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class TokenTransaction(Base):
    """Immutable double-entry ledger for all token movements."""

    __tablename__ = "token_transactions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True, nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)  # positive = credit, negative = debit
    balance_after: Mapped[int] = mapped_column(Integer, nullable=False)
    kind: Mapped[str] = mapped_column(String(48), nullable=False)
    reference_id: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class GenerationJob(Base):
    __tablename__ = "generation_jobs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True, nullable=False)
    mode: Mapped[str] = mapped_column(String(32), nullable=False)
    model_version: Mapped[str] = mapped_column(String(32), default="suno_v6", nullable=False)
    prompt: Mapped[str] = mapped_column(Text, default="", nullable=False)
    lyrics: Mapped[str | None] = mapped_column(Text, nullable=True)
    style_tags: Mapped[str | None] = mapped_column(String(512), nullable=True)
    excluded_styles: Mapped[str | None] = mapped_column(String(256), nullable=True)
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    vocal_gender: Mapped[str] = mapped_column(String(16), default="auto", nullable=False)
    instrumental: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    params_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    tokens_cost: Mapped[int] = mapped_column(Integer, nullable=False)
    tokens_refunded: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="queued", nullable=False)  # queued, processing, completed, failed
    provider_used: Mapped[str | None] = mapped_column(String(32), nullable=True)
    external_task_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship(back_populates="jobs")
    tracks: Mapped[list["Track"]] = relationship(back_populates="job")


class Track(Base):
    __tablename__ = "tracks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    job_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("generation_jobs.id"), nullable=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True, nullable=False)

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    genre: Mapped[str] = mapped_column(String(80), default="Поп", index=True, nullable=False)
    style_tags: Mapped[str] = mapped_column(String(512), default="", nullable=False)
    lyrics: Mapped[str | None] = mapped_column(Text, nullable=True)
    prompt: Mapped[str] = mapped_column(Text, default="", nullable=False)
    model_version: Mapped[str] = mapped_column(String(32), default="suno_v6", nullable=False)
    duration_sec: Mapped[int] = mapped_column(Integer, default=120, nullable=False)

    audio_url: Mapped[str] = mapped_column(String(512), nullable=False)
    wav_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    cover_url: Mapped[str | None] = mapped_column(String(512), nullable=True)

    is_public: Mapped[bool] = mapped_column(Boolean, default=True, index=True, nullable=False)
    plays_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    likes_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Optional gift card fields (killer feature)
    gift_recipient: Mapped[str | None] = mapped_column(String(120), nullable=True)
    gift_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)

    user: Mapped["User"] = relationship(back_populates="tracks")
    job: Mapped["GenerationJob | None"] = relationship(back_populates="tracks")
    comments: Mapped[list["TrackComment"]] = relationship(back_populates="track", cascade="all, delete-orphan")


class TrackLike(Base):
    __tablename__ = "track_likes"
    __table_args__ = (UniqueConstraint("user_id", "track_id", name="uq_user_track_like"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True, nullable=False)
    track_id: Mapped[str] = mapped_column(String(36), ForeignKey("tracks.id"), index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class TrackComment(Base):
    __tablename__ = "track_comments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    track_id: Mapped[str] = mapped_column(String(36), ForeignKey("tracks.id"), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    track: Mapped["Track"] = relationship(back_populates="comments")
    user: Mapped["User"] = relationship()


class UserFollow(Base):
    __tablename__ = "user_follows"
    __table_args__ = (UniqueConstraint("follower_id", "following_id", name="uq_user_follow"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    follower_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True, nullable=False)
    following_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class TrackReport(Base):
    __tablename__ = "track_reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    track_id: Mapped[str] = mapped_column(String(36), ForeignKey("tracks.id"), index=True, nullable=False)
    user_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    reason: Mapped[str] = mapped_column(String(500), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
