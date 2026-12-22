from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, get_optional_user
from app.core.database import get_db
from app.models.models import Track, TrackComment, TrackLike, TrackReport, User, UserFollow
from app.schemas.schemas import CommentCreateRequest, CommentOut, ReportTrackRequest, TrackAuthorOut, TrackOut

router = APIRouter(prefix="/api/tracks", tags=["tracks"])


async def _get_liked_track_ids(db: AsyncSession, user: Optional[User], track_ids: list[str]) -> set[str]:
    if not user or not track_ids:
        return set()
    res = await db.execute(
        select(TrackLike.track_id).where(
            TrackLike.user_id == user.id,
            TrackLike.track_id.in_(track_ids),
        )
    )
    return set(res.scalars().all())


def _to_track_out(track: Track, liked_ids: set[str]) -> TrackOut:
    return TrackOut(
        id=track.id,
        job_id=track.job_id,
        title=track.title,
        genre=track.genre,
        style_tags=track.style_tags,
        lyrics=track.lyrics,
        prompt=track.prompt,
        model_version=track.model_version,
        duration_sec=track.duration_sec,
        audio_url=track.audio_url,
        wav_url=track.wav_url,
        cover_url=track.cover_url,
        is_public=track.is_public,
        plays_count=track.plays_count,
        likes_count=track.likes_count,
        liked_by_me=track.id in liked_ids,
        gift_recipient=track.gift_recipient,
        gift_message=track.gift_message,
        author=TrackAuthorOut(
            id=track.user.id,
            username=track.user.username,
            display_name=track.user.display_name,
            avatar_url=track.user.avatar_url,
        ),
        created_at=track.created_at,
    )


@router.get("", response_model=list[TrackOut])
async def list_tracks(
    sort: str = Query(default="trending", pattern="^(trending|new|top)$"),
    genre: Optional[str] = None,
    q: Optional[str] = None,
    limit: int = Query(default=24, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Track)
        .options(selectinload(Track.user))
        .where(Track.is_public.is_(True))
    )
    if genre:
        stmt = stmt.where(Track.genre == genre)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Track.title.ilike(pattern),
                Track.style_tags.ilike(pattern),
                Track.genre.ilike(pattern),
            )
        )

    if sort == "new":
        stmt = stmt.order_by(desc(Track.created_at))
    elif sort == "top":
        stmt = stmt.order_by(desc(Track.plays_count), desc(Track.likes_count))
    else:
        stmt = stmt.order_by(desc(Track.likes_count), desc(Track.plays_count), desc(Track.created_at))

    stmt = stmt.offset(offset).limit(limit)
    res = await db.execute(stmt)
    tracks = list(res.scalars().all())
    liked_ids = await _get_liked_track_ids(db, user, [t.id for t in tracks])
    return [_to_track_out(t, liked_ids) for t in tracks]


@router.get("/genres")
async def list_genres(db: AsyncSession = Depends(get_db)):
    stmt = (
        select(Track.genre, func.count(Track.id).label("count"))
        .where(Track.is_public.is_(True))
        .group_by(Track.genre)
        .order_by(desc("count"))
    )
    res = await db.execute(stmt)
    rows = res.all()
    defaults = ["Поп", "Рэп / Хип-хоп", "Рок", "Шансон", "Электроника", "Лирика", "Поздравление", "Lo-Fi"]
    counts = {r[0]: r[1] for r in rows}
    ordered = [{"name": g, "count": counts.get(g, 0)} for g in defaults]
    for g, c in counts.items():
        if g not in defaults:
            ordered.append({"name": g, "count": c})
    return ordered


@router.get("/{track_id}", response_model=TrackOut)
async def get_track(
    track_id: str,
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Track).options(selectinload(Track.user)).where(Track.id == track_id)
    res = await db.execute(stmt)
    track = res.scalar_one_or_none()
    if not track:
        raise HTTPException(status_code=404, detail="Трек не найден")
    if not track.is_public and (not user or user.id != track.user_id):
        raise HTTPException(status_code=403, detail="Этот трек приватный")
    liked_ids = await _get_liked_track_ids(db, user, [track.id])
    followers_count = await db.scalar(
        select(func.count(UserFollow.id)).where(UserFollow.following_id == track.user_id)
    ) or 0
    is_following = False
    if user and user.id != track.user_id:
        f_res = await db.execute(
            select(UserFollow.id).where(
                UserFollow.follower_id == user.id,
                UserFollow.following_id == track.user_id,
            )
        )
        is_following = f_res.scalar_one_or_none() is not None

    out = _to_track_out(track, liked_ids)
    out.author.followers_count = int(followers_count)
    out.author.is_following = is_following
    return out


@router.get("/{track_id}/related", response_model=list[TrackOut])
async def get_related_tracks(
    track_id: str,
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    current = await db.get(Track, track_id)
    if not current:
        return []
    stmt = (
        select(Track)
        .options(selectinload(Track.user))
        .where(
            Track.is_public.is_(True),
            Track.id != track_id,
        )
        .order_by(
            (Track.user_id == current.user_id).desc(),
            (Track.genre == current.genre).desc(),
            desc(Track.likes_count),
        )
        .limit(6)
    )
    res = await db.execute(stmt)
    tracks = list(res.scalars().all())
    liked_ids = await _get_liked_track_ids(db, user, [t.id for t in tracks])
    return [_to_track_out(t, liked_ids) for t in tracks]


@router.post("/{track_id}/report", status_code=201)
async def report_track(
    track_id: str,
    req: ReportTrackRequest,
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    track = await db.get(Track, track_id)
    if not track:
        raise HTTPException(status_code=404, detail="Трек не найден")
    db.add(
        TrackReport(
            track_id=track_id,
            user_id=user.id if user else None,
            reason=req.reason.strip(),
        )
    )
    await db.commit()
    return {"status": "reported", "message": "Жалоба отправлена на модерацию. Спасибо!"}


@router.post("/{track_id}/play")
async def record_play(track_id: str, db: AsyncSession = Depends(get_db)):
    track = await db.get(Track, track_id)
    if not track:
        raise HTTPException(status_code=404, detail="Трек не найден")
    track.plays_count += 1
    await db.commit()
    return {"plays_count": track.plays_count}


@router.post("/{track_id}/like")
async def toggle_like(
    track_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    track = await db.get(Track, track_id)
    if not track:
        raise HTTPException(status_code=404, detail="Трек не найден")

    existing_res = await db.execute(
        select(TrackLike).where(TrackLike.user_id == user.id, TrackLike.track_id == track_id)
    )
    existing = existing_res.scalar_one_or_none()
    if existing:
        await db.delete(existing)
        track.likes_count = max(0, track.likes_count - 1)
        liked = False
    else:
        db.add(TrackLike(user_id=user.id, track_id=track_id))
        track.likes_count += 1
        liked = True

    await db.commit()
    return {"liked": liked, "likes_count": track.likes_count}


@router.get("/{track_id}/comments", response_model=list[CommentOut])
async def list_comments(track_id: str, db: AsyncSession = Depends(get_db)):
    stmt = (
        select(TrackComment)
        .options(selectinload(TrackComment.user))
        .where(TrackComment.track_id == track_id)
        .order_by(desc(TrackComment.created_at))
        .limit(50)
    )
    res = await db.execute(stmt)
    comments = res.scalars().all()
    return [
        CommentOut(
            id=c.id,
            content=c.content,
            author=TrackAuthorOut(
                id=c.user.id,
                username=c.user.username,
                display_name=c.user.display_name,
                avatar_url=c.user.avatar_url,
            ),
            created_at=c.created_at,
        )
        for c in comments
    ]


@router.post("/{track_id}/comments", response_model=CommentOut, status_code=201)
async def create_comment(
    track_id: str,
    req: CommentCreateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    track = await db.get(Track, track_id)
    if not track:
        raise HTTPException(status_code=404, detail="Трек не найден")
    comment = TrackComment(track_id=track_id, user_id=user.id, content=req.content.strip())
    db.add(comment)
    await db.commit()
    await db.refresh(comment)
    return CommentOut(
        id=comment.id,
        content=comment.content,
        author=TrackAuthorOut(
            id=user.id,
            username=user.username,
            display_name=user.display_name,
            avatar_url=user.avatar_url,
        ),
        created_at=comment.created_at,
    )
