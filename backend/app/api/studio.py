import json
from pathlib import Path
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import GenerationJob, Track, User
from app.schemas.schemas import (
    AudioUploadResponse,
    GenerateTrackRequest,
    GenerationJobOut,
    LyricsAssistRequest,
    LyricsAssistResponse,
    StressCheckRequest,
    StressCheckResponse,
    StudioChatRequest,
    StudioChatResponse,
    TrackAuthorOut,
    TrackOut,
)
from app.services.billing import debit_tokens, get_operation_cost
from app.services.llm import check_russian_stresses, generate_song_lyrics, studio_chat_turn
from app.services.storage import storage
from app.tasks.generation_worker import process_generation_job

router = APIRouter(prefix="/api/studio", tags=["studio"])

ALLOWED_AUDIO_EXTS = {".mp3", ".wav", ".ogg", ".m4a", ".flac"}
MAX_AUDIO_BYTES = 50 * 1024 * 1024  # 50 MB
SOURCE_REQUIRED_MODES = {"cover", "extend", "add_vocals", "add_instrumental", "split_stems", "convert_wav"}


def _serialize_track(track: Track, author: User, liked_ids: set[str] | None = None) -> TrackOut:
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
        liked_by_me=(track.id in liked_ids) if liked_ids else False,
        gift_recipient=track.gift_recipient,
        gift_message=track.gift_message,
        author=TrackAuthorOut(
            id=author.id,
            username=author.username,
            display_name=author.display_name,
            avatar_url=author.avatar_url,
        ),
        created_at=track.created_at,
    )


@router.post("/upload-audio", response_model=AudioUploadResponse)
async def upload_source_audio(
    file: UploadFile = File(...),
    _user: User = Depends(get_current_user),
):
    ext = Path(file.filename or "audio.mp3").suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTS:
        raise HTTPException(
            status_code=400,
            detail="Поддерживаются только аудиофайлы MP3, WAV, OGG, M4A или FLAC.",
        )

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Пустой файл")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Максимальный размер аудиофайла — 50 МБ")

    content_type = file.content_type or "audio/mpeg"
    stored_name = f"{uuid.uuid4()}{ext}"
    url = await storage.save_bytes("uploads", stored_name, data, content_type)
    return AudioUploadResponse(
        url=url,
        filename=file.filename or stored_name,
        size_bytes=len(data),
    )


@router.post("/generate", response_model=GenerationJobOut, status_code=status.HTTP_202_ACCEPTED)
async def create_generation_job(
    req: GenerateTrackRequest,
    background_tasks: BackgroundTasks,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if req.mode in ("simple", "sound") and not (req.prompt or "").strip():
        raise HTTPException(status_code=400, detail="Введите описание трека или промпт")
    if req.mode == "custom" and not req.instrumental and not (req.lyrics or req.prompt):
        raise HTTPException(status_code=400, detail="Введите текст песни или включите режим «Инструментал»")
    if req.mode in SOURCE_REQUIRED_MODES and not (req.source_track_id or req.source_audio_url):
        raise HTTPException(
            status_code=400,
            detail="Для этого режима загрузите аудиофайл (MP3/WAV) или выберите существующий трек из библиотеки.",
        )

    cost = get_operation_cost(req.mode, stem_count=req.stem_count)

    job = GenerationJob(
        user_id=user.id,
        mode=req.mode,
        model_version=req.model_version,
        prompt=(req.prompt or "").strip(),
        lyrics=req.lyrics,
        style_tags=req.style_tags,
        excluded_styles=req.excluded_styles,
        title=req.title,
        vocal_gender=req.vocal_gender,
        instrumental=req.instrumental,
        params_json=json.dumps(
            {
                "genre": req.genre,
                "style_weight": req.style_weight,
                "weirdness": req.weirdness,
                "duration_sec": req.duration_sec,
                "source_track_id": req.source_track_id,
                "source_audio_url": req.source_audio_url,
                "source_audio_weight": req.source_audio_weight,
                "extend_from_sec": req.extend_from_sec,
                "stem_count": req.stem_count,
                "is_public": req.is_public,
                "gift_recipient": req.gift_recipient,
                "gift_message": req.gift_message,
            },
            ensure_ascii=False,
        ),
        tokens_cost=cost,
        status="queued",
    )
    db.add(job)
    await db.flush()

    await debit_tokens(
        db=db,
        user=user,
        amount=cost,
        kind="generation_hold",
        description=f"Генерация трека ({req.mode}, модель {req.model_version})",
        reference_id=job.id,
    )
    await db.commit()
    await db.refresh(job)

    background_tasks.add_task(process_generation_job, job.id)

    return GenerationJobOut(
        id=job.id,
        mode=job.mode,
        model_version=job.model_version,
        title=job.title,
        prompt=job.prompt,
        tokens_cost=job.tokens_cost,
        status=job.status,
        provider_used=job.provider_used,
        error_message=job.error_message,
        tracks=[],
        created_at=job.created_at,
        completed_at=job.completed_at,
    )


@router.get("/jobs", response_model=list[GenerationJobOut])
async def list_my_jobs(
    limit: int = 20,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(GenerationJob)
        .options(selectinload(GenerationJob.tracks))
        .where(GenerationJob.user_id == user.id)
        .order_by(desc(GenerationJob.created_at))
        .limit(min(limit, 50))
    )
    res = await db.execute(stmt)
    jobs = res.scalars().all()
    out: list[GenerationJobOut] = []
    for job in jobs:
        out.append(
            GenerationJobOut(
                id=job.id,
                mode=job.mode,
                model_version=job.model_version,
                title=job.title,
                prompt=job.prompt,
                tokens_cost=job.tokens_cost,
                status=job.status,
                provider_used=job.provider_used,
                error_message=job.error_message,
                tracks=[_serialize_track(t, user) for t in job.tracks],
                created_at=job.created_at,
                completed_at=job.completed_at,
            )
        )
    return out


@router.post("/lyrics", response_model=LyricsAssistResponse)
async def assist_lyrics(
    req: LyricsAssistRequest,
    _user: User = Depends(get_current_user),
):
    return await generate_song_lyrics(
        topic=req.topic,
        genre=req.genre,
        mood=req.mood,
        occasion=req.occasion,
        language=req.language,
    )


@router.post("/stress-check", response_model=StressCheckResponse)
async def stress_check(
    req: StressCheckRequest,
    _user: User = Depends(get_current_user),
):
    return await check_russian_stresses(req.lyrics)


@router.post("/chat", response_model=StudioChatResponse)
async def studio_chat(
    req: StudioChatRequest,
    _user: User = Depends(get_current_user),
):
    return await studio_chat_turn(req.messages)
