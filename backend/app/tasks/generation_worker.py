from datetime import datetime, timezone
import json

from app.core.config import settings
from app.core.database import async_session_factory
from app.models.models import GenerationJob, Track, User
from app.services.billing import refund_job_tokens
from app.services.music_router import music_router
from app.services.ws_manager import ws_manager


def _to_public_url(url: str | None) -> str | None:
    if not url:
        return None
    if url.startswith("http://") or url.startswith("https://"):
        return url
    return f"{settings.API_BASE_URL.rstrip('/')}/{url.lstrip('/')}"


async def process_generation_job(job_id: str) -> None:
    """Async job executor: runs AI Music Router with failover, saves tracks, refunds tokens on failure."""
    async with async_session_factory() as db:
        job = await db.get(GenerationJob, job_id)
        if not job:
            return

        job.status = "processing"
        await db.commit()

        await ws_manager.send_to_user(
            job.user_id,
            {"type": "job_update", "job_id": job.id, "status": "processing"},
        )

        params = {}
        if job.params_json:
            try:
                params = json.loads(job.params_json)
            except Exception:
                params = {}

        # Resolve source track or uploaded audio URL for Cover / Extend / Vocals / Instrumental / Stems / WAV
        source_audio_url = params.get("source_audio_url")
        source_track_title = None
        source_external_task_id = None
        if params.get("source_track_id"):
            src_track = await db.get(Track, params["source_track_id"])
            if src_track:
                source_audio_url = source_audio_url or src_track.audio_url
                source_track_title = src_track.title
                if src_track.job_id:
                    src_job = await db.get(GenerationJob, src_track.job_id)
                    if src_job:
                        source_external_task_id = src_job.external_task_id

        payload = {
            "mode": job.mode,
            "model_version": job.model_version,
            "prompt": job.prompt,
            "lyrics": job.lyrics,
            "style_tags": job.style_tags,
            "excluded_styles": job.excluded_styles,
            "title": job.title,
            "genre": params.get("genre", "Поп"),
            "vocal_gender": job.vocal_gender,
            "instrumental": job.instrumental,
            "style_weight": params.get("style_weight", 65),
            "weirdness": params.get("weirdness", 50),
            "duration_sec": params.get("duration_sec", 150),
            "source_track_id": params.get("source_track_id"),
            "source_track_title": source_track_title,
            "source_external_task_id": source_external_task_id,
            "resolved_source_audio_url": _to_public_url(source_audio_url),
            "source_audio_weight": params.get("source_audio_weight", 65),
            "extend_from_sec": params.get("extend_from_sec"),
            "stem_count": params.get("stem_count", 2),
        }

        try:
            result = await music_router.generate(payload)
            created_track_ids: list[str] = []

            for variant in result.variants:
                track = Track(
                    job_id=job.id,
                    user_id=job.user_id,
                    title=variant.title,
                    genre=params.get("genre", "Поп"),
                    style_tags=variant.style_tags,
                    lyrics=variant.lyrics,
                    prompt=job.prompt,
                    model_version=job.model_version,
                    duration_sec=variant.duration_sec,
                    audio_url=variant.audio_url,
                    wav_url=variant.wav_url,
                    cover_url=variant.cover_url,
                    is_public=bool(params.get("is_public", True)),
                    gift_recipient=params.get("gift_recipient"),
                    gift_message=params.get("gift_message"),
                )
                db.add(track)
                await db.flush()
                created_track_ids.append(track.id)

            job.status = "completed"
            job.provider_used = result.provider_used
            job.external_task_id = result.external_task_id
            job.completed_at = datetime.now(timezone.utc)
            await db.commit()

            await ws_manager.send_to_user(
                job.user_id,
                {
                    "type": "job_update",
                    "job_id": job.id,
                    "status": "completed",
                    "track_ids": created_track_ids,
                },
            )
        except Exception as exc:
            job.status = "failed"
            job.error_message = str(exc)[:1000]
            job.completed_at = datetime.now(timezone.utc)
            await refund_job_tokens(db, job)
            await db.commit()

            user = await db.get(User, job.user_id)
            await ws_manager.send_to_user(
                job.user_id,
                {
                    "type": "job_update",
                    "job_id": job.id,
                    "status": "failed",
                    "error": job.error_message,
                    "token_balance": user.token_balance if user else None,
                },
            )
