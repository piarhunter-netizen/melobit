from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, get_optional_user
from app.core.database import get_db
from app.models.models import Track, TrackComment, TrackLike, User, UserFollow
from app.schemas.schemas import PublicProfileOut, TrackAuthorOut, TrackOut
from app.services.billing import get_active_subscription

router = APIRouter(prefix="/api/users", tags=["users"])


async def _find_user_or_404(db: AsyncSession, username: str) -> User:
    res = await db.execute(select(User).where(User.username == username))
    user = res.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    return user


@router.get("/{username}", response_model=PublicProfileOut)
async def get_public_profile(
    username: str,
    viewer: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    target = await _find_user_or_404(db, username)

    tracks_count = await db.scalar(
        select(func.count(Track.id)).where(Track.user_id == target.id, Track.is_public.is_(True))
    ) or 0
    total_plays = await db.scalar(
        select(func.coalesce(func.sum(Track.plays_count), 0)).where(
            Track.user_id == target.id, Track.is_public.is_(True)
        )
    ) or 0
    total_likes = await db.scalar(
        select(func.coalesce(func.sum(Track.likes_count), 0)).where(
            Track.user_id == target.id, Track.is_public.is_(True)
        )
    ) or 0
    followers_count = await db.scalar(
        select(func.count(UserFollow.id)).where(UserFollow.following_id == target.id)
    ) or 0
    following_count = await db.scalar(
        select(func.count(UserFollow.id)).where(UserFollow.follower_id == target.id)
    ) or 0
    comments_count = await db.scalar(
        select(func.count(TrackComment.id)).where(TrackComment.user_id == target.id)
    ) or 0

    is_following = False
    if viewer and viewer.id != target.id:
        existing = await db.execute(
            select(UserFollow.id).where(
                UserFollow.follower_id == viewer.id,
                UserFollow.following_id == target.id,
            )
        )
        is_following = existing.scalar_one_or_none() is not None

    active_sub = await get_active_subscription(db, target.id)

    return PublicProfileOut(
        id=target.id,
        username=target.username,
        display_name=target.display_name,
        avatar_url=target.avatar_url,
        bio=target.bio,
        banner_style=target.banner_style or "sunset",
        is_pro=active_sub is not None,
        tracks_count=int(tracks_count),
        total_plays=int(total_plays),
        total_likes=int(total_likes),
        followers_count=int(followers_count),
        following_count=int(following_count),
        comments_count=int(comments_count),
        is_following=is_following,
        is_me=(viewer.id == target.id) if viewer else False,
        created_at=target.created_at,
    )


@router.get("/{username}/tracks", response_model=list[TrackOut])
async def get_public_profile_tracks(
    username: str,
    tab: str = Query(default="popular", pattern="^(popular|new|liked)$"),
    viewer: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    target = await _find_user_or_404(db, username)

    if tab == "liked":
        stmt = (
            select(Track)
            .join(TrackLike, TrackLike.track_id == Track.id)
            .options(selectinload(Track.user))
            .where(TrackLike.user_id == target.id, Track.is_public.is_(True))
            .order_by(desc(TrackLike.created_at))
            .limit(50)
        )
    else:
        stmt = (
            select(Track)
            .options(selectinload(Track.user))
            .where(Track.user_id == target.id, Track.is_public.is_(True))
        )
        if tab == "new":
            stmt = stmt.order_by(desc(Track.created_at))
        else:
            stmt = stmt.order_by(desc(Track.likes_count), desc(Track.plays_count), desc(Track.created_at))
        stmt = stmt.limit(50)

    res = await db.execute(stmt)
    tracks = list(res.scalars().all())

    liked_ids: set[str] = set()
    if viewer and tracks:
        lres = await db.execute(
            select(TrackLike.track_id).where(
                TrackLike.user_id == viewer.id,
                TrackLike.track_id.in_([t.id for t in tracks]),
            )
        )
        liked_ids = set(lres.scalars().all())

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
            liked_by_me=t.id in liked_ids,
            gift_recipient=t.gift_recipient,
            gift_message=t.gift_message,
            author=TrackAuthorOut(
                id=t.user.id,
                username=t.user.username,
                display_name=t.user.display_name,
                avatar_url=t.user.avatar_url,
            ),
            created_at=t.created_at,
        )
        for t in tracks
    ]


@router.post("/{username}/follow")
async def toggle_follow(
    username: str,
    viewer: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    target = await _find_user_or_404(db, username)
    if target.id == viewer.id:
        raise HTTPException(status_code=400, detail="Нельзя подписаться на самого себя")

    existing_res = await db.execute(
        select(UserFollow).where(
            UserFollow.follower_id == viewer.id,
            UserFollow.following_id == target.id,
        )
    )
    existing = existing_res.scalar_one_or_none()
    if existing:
        await db.delete(existing)
        following = False
    else:
        db.add(UserFollow(follower_id=viewer.id, following_id=target.id))
        following = True

    await db.commit()
    followers_count = await db.scalar(
        select(func.count(UserFollow.id)).where(UserFollow.following_id == target.id)
    ) or 0
    return {"following": following, "followers_count": int(followers_count)}
