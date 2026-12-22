import json
import re
import httpx

from app.core.config import settings
from app.schemas.schemas import (
    ChatMessageItem,
    LyricsAssistResponse,
    StressCheckResponse,
    StudioChatDraft,
    StudioChatResponse,
)


# Common Russian homographs where Suno often makes stress mistakes
HOMOGRAPH_HINTS: dict[str, str] = {
    "замок": "зАмок (крепость) или замОк (дверной) — выделите ударную гласную ЗАГЛАВНОЙ буквой",
    "дорога": "дорОга (путь) или дорогА (ценна)",
    "плачу": "плАчу (слёзы) или плачУ (деньги)",
    "стоит": "стОит (цена) или стоИт (на месте)",
    "мука": "мУка (страдание) или мукА (хлебная)",
    "руки": "рУки (им.п.) или рукИ (род.п.)",
    "воды": "вОды (мн.ч.) или водЫ (род.п.)",
    "головы": "гОловы или головЫ",
    "стены": "стЕны или стенЫ",
}


async def _call_openrouter(system_prompt: str, user_prompt: str) -> str | None:
    if not settings.OPENROUTER_API_KEY:
        return None
    headers = {
        "Authorization": f"Bearer {settings.OPENROUTER_API_KEY}",
        "Content-Type": "application/json",
        "HTTP-Referer": settings.APP_BASE_URL,
        "X-Title": settings.APP_NAME,
    }
    body = {
        "model": settings.OPENROUTER_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.8,
    }
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{settings.OPENROUTER_BASE_URL.rstrip('/')}/chat/completions",
                headers=headers,
                json=body,
            )
            resp.raise_for_status()
            return resp.json()["choices"][0]["message"]["content"]
    except Exception:
        return None


async def generate_song_lyrics(
    topic: str,
    genre: str,
    mood: str,
    occasion: str | None = None,
    language: str = "Русский",
) -> LyricsAssistResponse:
    system = (
        "Ты профессиональный автор текстов песен для Suno AI. "
        "Отвечай СТРОГО в JSON формате с ключами: title, style_tags, lyrics. "
        "style_tags пиши на английском (жанр, настроение, вокал, BPM, инструменты). "
        "lyrics структурируй тегами [Intro], [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Bridge], [Outro]. "
        "Для трудных русских слов ставь ударение заглавной гласной (например, дорОга)."
    )
    user = (
        f"Тема: {topic}\nЖанр: {genre}\nНастроение: {mood}\n"
        f"Повод: {occasion or 'Обычный трек'}\nЯзык текста: {language}"
    )

    raw = await _call_openrouter(system, user)
    if raw:
        match = re.search(r"\{.*\}", raw, re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
                return LyricsAssistResponse(
                    title=str(parsed.get("title", topic[:40])),
                    style_tags=str(parsed.get("style_tags", f"{genre}, {mood}, studio vocal")),
                    lyrics=str(parsed.get("lyrics", "")),
                )
            except Exception:
                pass

    # Local intelligent template fallback when OpenRouter key isn't set yet
    title = topic[:42].strip().capitalize() or "Моя история"
    occasion_line = f"Сегодня особенный день — {occasion.lower()}," if occasion else "В этот вечер музыка звучит для нас,"
    lyrics = (
        "[Intro]\n(мягкое вступление, атмосферный бит)\n\n"
        f"[Verse 1]\n{occasion_line}\n"
        f"И в сердце снова загорается огонь.\n"
        f"О том, что важно: {topic.strip()},\n"
        "Мы сохраним в мелодии живой.\n\n"
        "[Chorus]\nПусть эта песня полетит сквозь время,\n"
        "В ней каждый звук наполнен теплотой!\n"
        "Забудь про грусть и все сомненья —\n"
        "Сегодня этот мир поёт с тобой!\n\n"
        "[Verse 2]\nПусть каждый шаг ведёт к большой мечте,\n"
        "И рядом будут верные друзья.\n"
        "Сияют звёзды в чистой высоте,\n"
        "И эта песня — только для тебя.\n\n"
        "[Outro]\n(затухающие аккорды, эхо вокала)"
    )
    return LyricsAssistResponse(
        title=title,
        style_tags=f"{genre}, {mood}, modern production, expressive Russian vocals, catchy chorus, 118 BPM",
        lyrics=lyrics,
    )


async def check_russian_stresses(lyrics: str) -> StressCheckResponse:
    """Killer feature over Sunobit: detects ambiguous Russian stresses & rhythm issues before spending tokens."""
    notes: list[str] = []
    lower = lyrics.lower()
    for word, hint in HOMOGRAPH_HINTS.items():
        if re.search(rf"\b{word}\b", lower):
            notes.append(f"Слово «{word}»: {hint}.")

    # Check if structural tags are missing
    if "[Verse" not in lyrics and "[Куплет" not in lyrics and "[Chorus" not in lyrics and "[Припев" not in lyrics:
        notes.append("Добавьте структурные теги [Verse], [Chorus], [Bridge] — Suno поёт с ними намного чище.")

    # Check overly long lines (> 16 syllables often get rushed by Suno)
    lines = [ln.strip() for ln in lyrics.splitlines() if ln.strip() and not ln.strip().startswith("[")]
    long_lines = [ln for ln in lines if len(re.findall(r"[аеёиоуыэюя]", ln.lower())) > 16]
    if long_lines:
        notes.append(f"Найдено слишком длинных строк ({len(long_lines)} шт., >16 слогов) — вокал может «проглатывать» слова.")

    # Optional OpenRouter refinement
    ai_annotated = await _call_openrouter(
        "Ты редактор текстов для Suno AI на русском. Верни ТОЛЬКО текст песни, где в словах с неочевидным ударением ударная гласная выделена ЗАГЛАВНОЙ буквой (например, дорОга, зАмок). Структурные теги [...] оставь без изменений.",
        lyrics,
    )

    if not notes:
        notes.append("Отличная структура! Опасных омографов и перегруженных строк не найдено.")

    return StressCheckResponse(
        annotated_lyrics=ai_annotated.strip() if ai_annotated else lyrics,
        notes=notes,
    )


async def studio_chat_turn(messages: list[ChatMessageItem]) -> StudioChatResponse:
    """Interactive AI songwriter chat: guides user and returns a ready-to-generate song draft."""
    system = (
        "Ты дружелюбный ИИ-продюсер и автор песен в музыкальной студии. "
        "Помогай пользователю придумать идею, жанр, настроение и текст песни (включая песни в подарок). "
        "Отвечай СТРОГО в JSON формате с полями: "
        '{"reply": "твой короткий ответ пользователю по-русски", '
        '"draft": null ИЛИ {"title": "...", "genre": "Поп|Рэп / Хип-хоп|Рок|Шансон|Электроника|Лирика|Поздравление|Lo-Fi", '
        '"style_tags": "english tags for Suno", "lyrics": "[Verse 1]\\n...\\n\\n[Chorus]\\n...", '
        '"vocal_gender": "auto|female|male", "gift_recipient": null или "Имя", "gift_message": null или "поздравление"}}. '
        "Как только пользователь описал тему/повод (даже в первом сообщении), сразу предложи готовый draft, "
        "который можно отредактировать или сразу отправить на генерацию!"
    )

    if settings.OPENROUTER_API_KEY:
        headers = {
            "Authorization": f"Bearer {settings.OPENROUTER_API_KEY}",
            "Content-Type": "application/json",
            "HTTP-Referer": settings.APP_BASE_URL,
            "X-Title": settings.APP_NAME,
        }
        body = {
            "model": settings.OPENROUTER_MODEL,
            "messages": [
                {"role": "system", "content": system},
                *[{"role": m.role, "content": m.content} for m in messages[-12:]],
            ],
            "temperature": 0.75,
        }
        try:
            async with httpx.AsyncClient(timeout=35.0) as client:
                resp = await client.post(
                    f"{settings.OPENROUTER_BASE_URL.rstrip('/')}/chat/completions",
                    headers=headers,
                    json=body,
                )
                resp.raise_for_status()
                raw = resp.json()["choices"][0]["message"]["content"]
                match = re.search(r"\{.*\}", raw, re.DOTALL)
                if match:
                    parsed = json.loads(match.group(0))
                    draft_raw = parsed.get("draft")
                    draft = StudioChatDraft(**draft_raw) if isinstance(draft_raw, dict) else None
                    return StudioChatResponse(
                        reply=str(parsed.get("reply", "Готово! Я подготовил черновик песни.")),
                        draft=draft,
                    )
        except Exception:
            pass

    # Smart local Russian assistant fallback when OpenRouter key isn't configured yet
    last_text = messages[-1].content.strip()
    lower = last_text.lower()

    genre = "Поп"
    if any(k in lower for k in ("рэп", "хип", "бит", "rap")):
        genre = "Рэп / Хип-хоп"
    elif any(k in lower for k in ("рок", "гитар", "rock")):
        genre = "Рок"
    elif any(k in lower for k in ("шансон", "душевн", "дорог")):
        genre = "Шансон"
    elif any(k in lower for k in ("день рожд", "свадьб", "юбиле", "поздрав", "маме", "другу", "подарок")):
        genre = "Поздравление"
    elif any(k in lower for k in ("электро", "техно", "клуб", "синт")):
        genre = "Электроника"

    vocal_gender: str = "auto"
    if any(k in lower for k in ("женск", "девушк")):
        vocal_gender = "female"
    elif any(k in lower for k in ("мужск", "парен", "мужчин")):
        vocal_gender = "male"

    recipient_match = re.search(r"(?:для|именинник[ау]?|поздрав\w*)\s+([А-ЯЁ][а-яё]{2,20})", last_text)
    recipient = recipient_match.group(1) if recipient_match else None

    generated = await generate_song_lyrics(
        topic=last_text,
        genre=genre,
        mood="Тёплое праздничное" if genre == "Поздравление" else "Яркое эмоциональное",
        occasion=f"Поздравление для {recipient}" if recipient else None,
    )
    draft = StudioChatDraft(
        title=generated.title,
        genre=genre,
        style_tags=generated.style_tags,
        lyrics=generated.lyrics,
        vocal_gender=vocal_gender,  # type: ignore[arg-type]
        gift_recipient=recipient,
        gift_message=f"С наилучшими пожеланиями! Эта песня создана специально для тебя." if recipient else None,
    )
    return StudioChatResponse(
        reply=(
            f"Отличная идея! Я подобрал жанр «{genre}», теги стиля и написал текст песни «{draft.title}». "
            "Можешь уточнить детали в чате (например, сменить жанр, добавить имена или шутки) "
            "или сразу нажать «Применить черновик и создать трек»!"
        ),
        draft=draft,
    )
