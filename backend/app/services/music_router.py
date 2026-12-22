import asyncio
from dataclasses import dataclass
import io
import math
import random
import struct
from typing import Optional
import uuid
import wave

import httpx

from app.core.config import settings
from app.services.storage import storage


@dataclass
class GeneratedVariant:
    title: str
    audio_url: str
    cover_url: Optional[str]
    duration_sec: int
    lyrics: Optional[str]
    style_tags: str
    external_id: str
    wav_url: Optional[str] = None


@dataclass
class RouterResult:
    provider_used: str
    external_task_id: str
    variants: list[GeneratedVariant]


def _synthesize_demo_wav(seed: int, duration_sec: int = 12, sample_rate: int = 22050) -> bytes:
    """Synthesize a pleasant polyphonic chord progression WAV so sandbox mode plays real music."""
    rng = random.Random(seed)
    scales = [
        [261.63, 329.63, 392.00, 493.88],
        [220.00, 261.63, 329.63, 392.00],
        [174.61, 220.00, 261.63, 349.23],
        [196.00, 246.94, 293.66, 392.00],
    ]
    if rng.random() > 0.5:
        scales = list(reversed(scales))

    total_samples = duration_sec * sample_rate
    chord_len = total_samples // len(scales)
    bpm = rng.choice([96, 108, 120, 128])
    beat_samples = int(sample_rate * 60 / bpm)

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)

        frames = bytearray()
        for i in range(total_samples):
            t = i / sample_rate
            chord_idx = min(i // chord_len, len(scales) - 1)
            chord = scales[chord_idx]

            sample = 0.0
            for idx, freq in enumerate(chord):
                sample += 0.16 * math.sin(2 * math.pi * freq * t)
                if idx == 0:
                    sample += 0.12 * math.sin(2 * math.pi * (freq * 0.5) * t)

            beat_pos = (i % beat_samples) / beat_samples
            kick_env = math.exp(-beat_pos * 10.0)
            sample += 0.18 * kick_env * math.sin(2 * math.pi * (55.0 + 40.0 * kick_env) * t)

            env = 1.0
            if i < sample_rate * 0.5:
                env = i / (sample_rate * 0.5)
            elif i > total_samples - sample_rate * 0.8:
                env = (total_samples - i) / (sample_rate * 0.8)

            val = max(-0.95, min(0.95, sample * env))
            frames.extend(struct.pack("<h", int(val * 32767)))

        wf.writeframes(bytes(frames))
    return buf.getvalue()


def _generate_svg_cover(title: str, genre: str, seed: int) -> bytes:
    rng = random.Random(seed)
    palettes = [
        ("#ff662e", "#ff944d", "#141418"),
        ("#f97316", "#e11d48", "#18181b"),
        ("#0ea5e9", "#6366f1", "#0f172a"),
        ("#10b981", "#06b6d4", "#022c22"),
        ("#a855f7", "#ec4899", "#1e1b4b"),
    ]
    c1, c2, bg = rng.choice(palettes)
    safe_title = (title or "Новый трек")[:26].replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    safe_genre = (genre or "AI Music")[:22].replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="{c1}"/>
      <stop offset="100%" stop-color="{c2}"/>
    </linearGradient>
    <radialGradient id="r" cx="30%" cy="30%" r="70%">
      <stop offset="0%" stop-color="{c1}" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="{bg}" stop-opacity="0.95"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="{bg}"/>
  <rect width="512" height="512" fill="url(#r)"/>
  <circle cx="380" cy="140" r="140" fill="url(#g)" opacity="0.35"/>
  <circle cx="130" cy="390" r="110" fill="url(#g)" opacity="0.25"/>
  <rect x="44" y="44" width="150" height="34" rx="17" fill="rgba(255,255,255,0.16)"/>
  <text x="119" y="66" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="14" font-weight="700">{safe_genre}</text>
  <text x="44" y="420" fill="#ffffff" font-family="Arial, sans-serif" font-size="30" font-weight="800">{safe_title}</text>
  <text x="44" y="458" fill="rgba(255,255,255,0.72)" font-family="Arial, sans-serif" font-size="16">AI Studio • Suno V6</text>
</svg>"""
    return svg.encode("utf-8")


class BaseMusicProvider:
    name: str = "base"

    def is_configured(self) -> bool:
        return False

    async def generate(self, payload: dict) -> RouterResult:
        raise NotImplementedError


class MockMusicProvider(BaseMusicProvider):
    name = "mock"

    def is_configured(self) -> bool:
        return True

    async def generate(self, payload: dict) -> RouterResult:
        await asyncio.sleep(1.5)
        mode = payload.get("mode", "simple")
        base_title = (
            payload.get("title")
            or payload.get("source_track_title")
            or (payload.get("prompt") or "Ночной бит")[:36].strip()
            or "Новый трек"
        )
        genre = payload.get("genre") or "Поп"
        style_tags = payload.get("style_tags") or f"{genre}, studio quality, clean mix"
        lyrics = payload.get("lyrics") or (
            "[Куплет 1]\nОгни большого города зовут нас в путь,\n"
            "Включаем громче музыку — и не уснуть.\n\n"
            "[Припев]\nЛетим навстречу новому рассвету,\n"
            "Поём свою мелодию по всему свету!"
            if not payload.get("instrumental") and mode not in ("sound", "split_stems", "convert_wav")
            else None
        )

        if mode == "split_stems":
            labels = [" (Вокал / Stem)", " (Инструментал / Минус)"]
        elif mode == "convert_wav":
            labels = [" (Studio WAV 16-bit)"]
        elif mode == "sound":
            labels = [" (SFX)"]
        elif mode == "cover":
            labels = [" (Кавер v1)", " (Кавер v2)"]
        elif mode == "extend":
            labels = [" (Продление v1)", " (Продление v2)"]
        else:
            labels = [" (Версия 1)", " (Версия 2)"]

        variants: list[GeneratedVariant] = []
        for suffix in labels:
            seed = random.randint(1000, 999999)
            wav_bytes = _synthesize_demo_wav(seed=seed, duration_sec=12)
            audio_url = await storage.save_bytes("tracks", f"{uuid.uuid4()}.wav", wav_bytes, "audio/wav")
            cover_bytes = _generate_svg_cover(base_title, genre, seed)
            cover_url = await storage.save_bytes("covers", f"{uuid.uuid4()}.svg", cover_bytes, "image/svg+xml")

            variants.append(
                GeneratedVariant(
                    title=f"{base_title}{suffix}",
                    audio_url=audio_url,
                    wav_url=audio_url if mode == "convert_wav" else None,
                    cover_url=cover_url,
                    duration_sec=12,
                    lyrics=lyrics,
                    style_tags=style_tags,
                    external_id=f"mock-{seed}",
                )
            )

        return RouterResult(
            provider_used="mock",
            external_task_id=f"mock-task-{uuid.uuid4().hex[:10]}",
            variants=variants,
        )


async def _parse_suno_variants(raw_tracks: list[dict], fallback_title: str, fallback_style: str, fallback_lyrics: Optional[str]) -> list[GeneratedVariant]:
    variants: list[GeneratedVariant] = []
    for item in raw_tracks:
        # Prefer audiostream.kie.ai (fast 0.5s download from RF VPS, avoids tempfile.aiquickdraw throttling)
        stream_url = item.get("stream_audio_url") or item.get("streamAudioUrl") or ""
        audio_url = item.get("audioUrl") or item.get("audio_url") or ""
        remote_cover = item.get("imageUrl") or item.get("image_url") or ""

        local_audio = None
        for candidate in (stream_url, audio_url):
            if candidate:
                local_audio = await storage.download_and_store(
                    candidate, "tracks", ext="mp3", content_type="audio/mpeg", fallback_to_remote=False
                )
                if local_audio:
                    break

        track_title = item.get("title") or fallback_title
        local_cover = await storage.download_and_store(remote_cover, "covers", ext="jpg", content_type="image/jpeg", fallback_to_remote=False)
        if not local_cover:
            cover_bytes = _generate_svg_cover(track_title, fallback_style.split(",")[0][:20], random.randint(1000, 999999))
            local_cover = await storage.save_bytes("covers", f"{uuid.uuid4()}.svg", cover_bytes, "image/svg+xml")

        variants.append(
            GeneratedVariant(
                title=track_title,
                audio_url=local_audio or stream_url or audio_url,
                cover_url=local_cover,
                duration_sec=int(item.get("duration") or 120),
                lyrics=item.get("prompt") or fallback_lyrics,
                style_tags=item.get("tags") or fallback_style,
                external_id=str(item.get("id") or uuid.uuid4()),
            )
        )
    return variants


class KieProvider(BaseMusicProvider):
    """Primary live Suno provider: Kie.ai unified Music API (/api/v1/jobs/createTask, $0.06/gen, V6/V6_1)."""

    name = "kie"

    def is_configured(self) -> bool:
        return bool(settings.KIE_API_KEY)

    def _map_model(self, model_version: str) -> str:
        mapping = {
            "suno_v6_1": "V6_1",
            "suno_v6_1_wild": "V6_1_WILD",
            "suno_v6": "V6",
            "suno_v6_wild": "V6_WILD",
            "suno_v6_mini": "V6_MINI",
            "suno_v5_5": "V6",
        }
        return mapping.get(model_version, "V6")

    def _extract_result_json(self, record_data: dict) -> dict:
        import json as _json

        raw = record_data.get("resultJson") or record_data.get("response") or record_data.get("result")
        if isinstance(raw, str):
            try:
                return _json.loads(raw)
            except Exception:
                return {}
        if isinstance(raw, dict):
            return raw
        return {}

    async def generate(self, payload: dict) -> RouterResult:
        headers = {
            "Authorization": f"Bearer {settings.KIE_API_KEY}",
            "Content-Type": "application/json",
        }
        base = settings.KIE_API_BASE_URL.rstrip("/")
        mode = payload.get("mode", "simple")
        title = (payload.get("title") or payload.get("source_track_title") or "AI Track")[:80]
        style = (payload.get("style_tags") or payload.get("genre", "Russian pop"))[:1000]
        suno_model = self._map_model(payload.get("model_version", "suno_v6"))
        upload_url = payload.get("resolved_source_audio_url")
        instrumental = bool(payload.get("instrumental", False))

        # Unified Kie.ai Music API (/api/v1/jobs/createTask)
        if mode == "cover" and upload_url:
            task_model = "ai-music-api/upload-and-cover-audio"
            task_input: dict = {
                "upload_url": upload_url,
                "custom_mode": True,
                "instrumental": instrumental,
                "model": suno_model,
                "title": title,
                "style": style,
                "audio_weight": round(float(payload.get("source_audio_weight", 65)) / 100.0, 2),
            }
            if not instrumental and (payload.get("lyrics") or payload.get("prompt")):
                task_input["lyrics"] = (payload.get("lyrics") or payload.get("prompt"))[:5000]
        elif mode == "extend" and upload_url:
            task_model = "ai-music-api/upload-and-extend-audio"
            task_input = {
                "upload_url": upload_url,
                "custom_mode": True,
                "instrumental": instrumental,
                "model": suno_model,
                "title": title,
                "style": style,
                "continue_at": int(payload.get("extend_from_sec") or 30),
            }
            if not instrumental and (payload.get("lyrics") or payload.get("prompt")):
                task_input["lyrics"] = (payload.get("lyrics") or payload.get("prompt"))[:5000]
        elif mode == "add_vocals" and upload_url:
            task_model = "ai-music-api/add-vocals"
            task_input = {
                "upload_url": upload_url,
                "prompt": (payload.get("lyrics") or payload.get("prompt") or "")[:5000],
                "style": style,
                "title": title,
                "model": suno_model,
            }
            if payload.get("excluded_styles"):
                task_input["negative_tags"] = payload["excluded_styles"][:1000]
        elif mode == "add_instrumental" and upload_url:
            task_model = "ai-music-api/add-instrumental"
            task_input = {
                "upload_url": upload_url,
                "title": title,
                "tags": style,
                "model": suno_model,
            }
            if payload.get("excluded_styles"):
                task_input["negative_tags"] = payload["excluded_styles"][:1000]
        elif mode == "split_stems":
            task_model = "ai-music-api/separate-vocals"
            task_input = {
                "task_id": payload.get("source_external_task_id") or "",
                "audio_id": payload.get("source_track_id") or "",
                "type": "split_stem" if payload.get("stem_count") == 12 else "separate_vocal",
            }
            if not task_input["task_id"] and upload_url:
                task_input["audio_url"] = upload_url
        elif mode == "convert_wav":
            task_model = "ai-music-api/convert-to-wav-format"
            task_input = {
                "task_id": payload.get("source_external_task_id") or "",
                "audio_id": payload.get("source_track_id") or "",
            }
        elif mode == "sound":
            task_model = "ai-music-api/sounds"
            task_input = {
                "prompt": (payload.get("prompt") or title)[:500],
            }
        else:
            task_model = "ai-music-api/generate"
            has_custom_lyrics = mode in ("custom", "ai_chat") and bool(payload.get("lyrics") or payload.get("style_tags"))
            if has_custom_lyrics:
                task_input = {
                    "custom_mode": True,
                    "instrumental": instrumental,
                    "model": suno_model,
                    "title": title,
                    "style": style,
                    "style_weight": round(float(payload.get("style_weight", 65)) / 100.0, 2),
                    "weirdness_constraint": round(float(payload.get("weirdness", 50)) / 100.0, 2),
                }
                if not instrumental:
                    task_input["lyrics"] = (payload.get("lyrics") or payload.get("prompt") or "")[:5000]
                if payload.get("excluded_styles"):
                    task_input["negative_tags"] = payload["excluded_styles"][:1000]
                if not instrumental and payload.get("vocal_gender") in ("male", "female"):
                    task_input["vocal_gender"] = "m" if payload["vocal_gender"] == "male" else "f"
            else:
                # Non-Custom Mode: strictly omit custom-only parameters (duration/vocal_gender/weights)
                task_input = {
                    "custom_mode": False,
                    "instrumental": instrumental,
                    "model": suno_model,
                    "prompt": (payload.get("prompt") or f"{style}: {title}")[:3000],
                }
                if payload.get("style_tags"):
                    task_input["style"] = style

        req_body = {"model": task_model, "input": task_input}

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(f"{base}/jobs/createTask", headers=headers, json=req_body)
            resp.raise_for_status()
            data = resp.json()
            if data.get("code") not in (None, 200):
                raise RuntimeError(f"Kie.ai ошибка ({data.get('code')}): {data.get('msg') or data}")
            task_id = (data.get("data") or {}).get("taskId")
            if not task_id:
                raise RuntimeError(f"Kie.ai не вернул taskId: {data}")

            # Poll GET /api/v1/jobs/recordInfo?taskId=... up to 4 minutes
            for _ in range(48):
                await asyncio.sleep(5)
                status_resp = await client.get(
                    f"{base}/jobs/recordInfo",
                    headers=headers,
                    params={"taskId": task_id},
                )
                status_resp.raise_for_status()
                st = status_resp.json().get("data") or {}
                state = (st.get("state") or st.get("status") or "").lower()

                if state in ("success", "completed", "complete"):
                    res_obj = self._extract_result_json(st)
                    raw_tracks = (
                        res_obj.get("data")
                        or res_obj.get("sunoData")
                        or res_obj.get("tracks")
                        or (res_obj.get("response") or {}).get("sunoData")
                        or []
                    )
                    if isinstance(raw_tracks, list) and raw_tracks:
                        variants = await _parse_suno_variants(raw_tracks, title, style, payload.get("lyrics"))
                        if variants:
                            return RouterResult(provider_used=self.name, external_task_id=task_id, variants=variants)

                    # Handle direct resultUrls / WAV / stem objects
                    result_urls = res_obj.get("resultUrls") or []
                    if isinstance(result_urls, list) and result_urls:
                        variants = []
                        for idx, url in enumerate(result_urls):
                            ext = "wav" if str(url).lower().endswith(".wav") or mode == "convert_wav" else "mp3"
                            ct = "audio/wav" if ext == "wav" else "audio/mpeg"
                            loc = await storage.download_and_store(str(url), "tracks", ext=ext, content_type=ct)
                            variants.append(
                                GeneratedVariant(
                                    title=f"{title} ({idx + 1})" if len(result_urls) > 1 else title,
                                    audio_url=loc or str(url),
                                    wav_url=(loc or str(url)) if ext == "wav" else None,
                                    cover_url=None,
                                    duration_sec=120,
                                    lyrics=payload.get("lyrics"),
                                    style_tags=style,
                                    external_id=f"{task_id}-{idx}",
                                )
                            )
                        return RouterResult(provider_used=self.name, external_task_id=task_id, variants=variants)

                    vocal_url = res_obj.get("vocal_url") or res_obj.get("vocalUrl")
                    inst_url = res_obj.get("instrumental_url") or res_obj.get("instrumentalUrl")
                    if vocal_url or inst_url:
                        stem_variants: list[GeneratedVariant] = []
                        if vocal_url:
                            loc = await storage.download_and_store(vocal_url, "tracks", ext="mp3", content_type="audio/mpeg")
                            stem_variants.append(
                                GeneratedVariant(f"{title} (Вокал)", loc or vocal_url, None, 120, None, "vocals stem", f"{task_id}-v")
                            )
                        if inst_url:
                            loc = await storage.download_and_store(inst_url, "tracks", ext="mp3", content_type="audio/mpeg")
                            stem_variants.append(
                                GeneratedVariant(f"{title} (Минус)", loc or inst_url, None, 120, None, "instrumental stem", f"{task_id}-i")
                            )
                        return RouterResult(provider_used=self.name, external_task_id=task_id, variants=stem_variants)

                elif state in ("fail", "failed", "error"):
                    fail_msg = st.get("failMsg") or st.get("errorMessage") or state
                    raise RuntimeError(f"Kie.ai generation failed: {fail_msg}")

        raise TimeoutError("Превышено время ожидания генерации от Kie.ai")


class SunoApiProvider(BaseMusicProvider):
    """Failover live Suno provider: SunoAPI.org (compatible Suno gateway used by Sunobit)."""

    name = "sunoapi"

    def is_configured(self) -> bool:
        return bool(settings.SUNOAPI_API_KEY)

    async def generate(self, payload: dict) -> RouterResult:
        headers = {
            "Authorization": f"Bearer {settings.SUNOAPI_API_KEY}",
            "Content-Type": "application/json",
        }
        base = settings.SUNOAPI_API_BASE_URL.rstrip("/")
        mode = payload.get("mode", "simple")
        custom_mode = mode in ("custom", "ai_chat")
        title = payload.get("title") or payload.get("source_track_title") or "AI Track"
        style = payload.get("style_tags") or payload.get("genre", "Pop")
        body = {
            "prompt": payload.get("lyrics") if custom_mode and payload.get("lyrics") else payload.get("prompt", ""),
            "style": style,
            "title": title,
            "customMode": custom_mode,
            "instrumental": bool(payload.get("instrumental", False) or mode == "sound"),
            "model": "V5",
        }
        if payload.get("resolved_source_audio_url"):
            body["uploadUrl"] = payload["resolved_source_audio_url"]

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(f"{base}/generate", headers=headers, json=body)
            resp.raise_for_status()
            data = resp.json()
            task_id = data.get("data", {}).get("taskId")
            if not task_id:
                raise RuntimeError(f"SunoAPI не вернул taskId: {data}")

            for _ in range(48):
                await asyncio.sleep(5)
                status_resp = await client.get(f"{base}/generate/record-info", headers=headers, params={"taskId": task_id})
                status_resp.raise_for_status()
                st = status_resp.json().get("data", {})
                state = (st.get("status") or "").upper()
                if state == "SUCCESS" and st.get("response", {}).get("sunoData"):
                    variants = await _parse_suno_variants(st["response"]["sunoData"], title, style, payload.get("lyrics"))
                    return RouterResult(provider_used=self.name, external_task_id=task_id, variants=variants)
                elif "FAILED" in state or "ERROR" in state:
                    raise RuntimeError(f"SunoAPI generation failed: {state}")

        raise TimeoutError("Превышено время ожидания генерации от SunoAPI")


class MurekaProvider(BaseMusicProvider):
    """Official open developer API fallback: Mureka V9.5 (mureka.ai)."""

    name = "mureka"

    def is_configured(self) -> bool:
        return bool(settings.MUREKA_API_KEY)

    async def generate(self, payload: dict) -> RouterResult:
        headers = {
            "Authorization": f"Bearer {settings.MUREKA_API_KEY}",
            "Content-Type": "application/json",
        }
        base = settings.MUREKA_API_BASE_URL.rstrip("/")
        title = payload.get("title") or "AI Track"
        style = payload.get("style_tags") or payload.get("genre", "Pop")
        body = {
            "lyrics": payload.get("lyrics") or payload.get("prompt") or "[Instrumental]",
            "model": "auto",
            "prompt": style,
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(f"{base}/song/generate", headers=headers, json=body)
            resp.raise_for_status()
            task_id = resp.json().get("id")
            if not task_id:
                raise RuntimeError("Mureka не вернул task id")
            for _ in range(48):
                await asyncio.sleep(5)
                st_resp = await client.get(f"{base}/song/query/{task_id}", headers=headers)
                st_resp.raise_for_status()
                st = st_resp.json()
                status_str = (st.get("status") or "").lower()
                if status_str == "succeeded" and st.get("choices"):
                    variants: list[GeneratedVariant] = []
                    for idx, ch in enumerate(st["choices"]):
                        url = ch.get("url") or ""
                        local_audio = await storage.download_and_store(url, "tracks", ext="mp3", content_type="audio/mpeg")
                        variants.append(
                            GeneratedVariant(
                                title=f"{title} (v{idx + 1})",
                                audio_url=local_audio or url,
                                cover_url=None,
                                duration_sec=int((ch.get("duration") or 120000) / 1000),
                                lyrics=payload.get("lyrics"),
                                style_tags=style,
                                external_id=str(ch.get("id") or uuid.uuid4()),
                            )
                        )
                    return RouterResult(provider_used=self.name, external_task_id=str(task_id), variants=variants)
                elif status_str in ("failed", "timeouted", "cancelled"):
                    raise RuntimeError(f"Mureka failed: {status_str}")

        raise TimeoutError("Превышено время ожидания Mureka")


class AIMusicRouter:
    """Multi-provider failover router: tries configured live providers in order, or mock in sandbox."""

    def __init__(self) -> None:
        self.providers: dict[str, BaseMusicProvider] = {
            "kie": KieProvider(),
            "sunoapi": SunoApiProvider(),
            "mureka": MurekaProvider(),
            "mock": MockMusicProvider(),
        }

    async def generate(self, payload: dict) -> RouterResult:
        if settings.MUSIC_PROVIDER_MODE.lower() == "mock":
            return await self.providers["mock"].generate(payload)

        errors: list[str] = []
        for provider_name in settings.provider_order:
            provider = self.providers.get(provider_name)
            if not provider or not provider.is_configured():
                continue
            try:
                return await provider.generate(payload)
            except Exception as exc:
                errors.append(f"{provider_name}: {exc}")

        if not errors:
            if settings.DEBUG:
                return await self.providers["mock"].generate(payload)
            raise RuntimeError("Не настроен ни один провайдер генерации (KIE_API_KEY / SUNOAPI_API_KEY / MUREKA_API_KEY).")

        raise RuntimeError("Все провайдеры генерации недоступны: " + " | ".join(errors))


music_router = AIMusicRouter()
