from fastapi import APIRouter, Depends
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import build_user_out, get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.models.models import TokenTransaction, Track, User
from app.schemas.schemas import ProfileUpdateRequest, TokenTransactionOut, TrackAuthorOut, TrackOut, UserOut

router = APIRouter(prefix="/api/profile", tags=["profile"])

ALLOWED_BANNERS = {"sunset", "midnight", "ocean", "violet", "emerald"}


@router.patch("/me", response_model=UserOut)
async def update_my_profile(
    req: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if req.display_name is not None:
        user.display_name = req.display_name.strip()
    if req.bio is not None:
        user.bio = req.bio.strip() or None
    if req.banner_style is not None and req.banner_style in ALLOWED_BANNERS:
        user.banner_style = req.banner_style
    await db.commit()
    await db.refresh(user)
    return await build_user_out(db, user)


@router.get("/tracks", response_model=list[TrackOut])
async def my_tracks(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Track)
        .options(selectinload(Track.user))
        .where(Track.user_id == user.id)
        .order_by(desc(Track.created_at))
        .limit(100)
    )
    res = await db.execute(stmt)
    tracks = res.scalars().all()
    return [
        TrackOut(
            id=t.id,
            job_id=t.job_id,
            title=t.title,
            genre=t.genre,
            style_tags=t.style_tags,
            lyrics=t.lyrics,
            prompt=t.prompt,
            model_version=t.model_version,
            duration_sec=t.duration_sec,
            audio_url=t.audio_url,
            wav_url=t.wav_url,
            cover_url=t.cover_url,
            is_public=t.is_public,
            plays_count=t.plays_count,
            likes_count=t.likes_count,
            liked_by_me=False,
            gift_recipient=t.gift_recipient,
            gift_message=t.gift_message,
            author=TrackAuthorOut(
                id=user.id,
                username=user.username,
                display_name=user.display_name,
                avatar_url=user.avatar_url,
            ),
            created_at=t.created_at,
        )
        for t in tracks
    ]


@router.get("/transactions", response_model=list[TokenTransactionOut])
async def my_transactions(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(TokenTransaction)
        .where(TokenTransaction.user_id == user.id)
        .order_by(desc(TokenTransaction.created_at))
        .limit(100)
    )
    res = await db.execute(stmt)
    return [TokenTransactionOut.model_validate(tx) for tx in res.scalars().all()]


@router.get("/referrals")
async def my_referrals(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    invited_count = await db.scalar(
        select(func.count(User.id)).where(User.referred_by_id == user.id)
    )
    rewarded_count = await db.scalar(
        select(func.count(User.id)).where(
            User.referred_by_id == user.id,
            User.referral_rewarded.is_(True),
        )
    )
    return {
        "referral_code": user.referral_code,
        "referral_link": f"{settings.APP_BASE_URL.rstrip('/')}/auth?ref={user.referral_code}",
        "bonus_per_friend": settings.REFERRAL_BONUS_TOKENS,
        "invited_count": invited_count or 0,
        "rewarded_count": rewarded_count or 0,
        "earned_tokens": (rewarded_count or 0) * settings.REFERRAL_BONUS_TOKENS,
    }
