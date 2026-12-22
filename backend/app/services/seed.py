import uuid

from sqlalchemy import func, select

from app.core.database import async_session_factory
from app.core.security import generate_referral_code, hash_password
from app.models.models import Track, User
from app.services.music_router import _generate_svg_cover, _synthesize_demo_wav
from app.services.storage import storage


DEMO_TRACKS = [
    {
        "title": "Неоновый рассвет",
        "genre": "Поп",
        "style_tags": "synthpop, female Russian vocals, energetic, 124 BPM, club mix",
        "lyrics": "[Verse 1]\nФонари погасли, город спит в тиши,\nНо в наушниках ритм нашей души.\n\n[Chorus]\nНеоновый рассвет зажигает огни,\nМы танцуем до утра — только я и ты!",
        "plays": 1420,
        "likes": 187,
        "seed": 101,
    },
    {
        "title": "Ночной проспект",
        "genre": "Рэп / Хип-хоп",
        "style_tags": "russian hip-hop, deep 808 bass, atmospheric pads, male vocal, 94 BPM",
        "lyrics": "[Verse 1]\nМокрый асфальт отражает огни витрин,\nКаждый шаг к мечте — я здесь не один.\n\n[Chorus]\nНочной проспект, дымка над рекой,\nМой бит летит над сонною Москвой.",
        "plays": 980,
        "likes": 134,
        "seed": 202,
    },
    {
        "title": "С Днём Рождения, Анна!",
        "genre": "Поздравление",
        "style_tags": "warm acoustic pop, festive, upbeat guitar, Russian duet vocals",
        "lyrics": "[Chorus]\nС Днём Рождения, Анна, сияй ярче звёзд!\nПусть сбываются сотни желаний и грёз!",
        "plays": 740,
        "likes": 96,
        "seed": 303,
        "gift_recipient": "Анна",
        "gift_message": "С Днём Рождения! Пусть этот год будет полон музыки, путешествий и счастья!",
    },
    {
        "title": "Гроза над Балтикой",
        "genre": "Рок",
        "style_tags": "alternative rock, driving electric guitars, emotional male vocal, 136 BPM",
        "lyrics": "[Verse 1]\nВетер с моря рвёт паруса,\nВ тёмном небе гремит гроза.\n\n[Chorus]\nМы не свернём с выбранного пути,\nВперёд сквозь бурю к солнцу идти!",
        "plays": 1150,
        "likes": 162,
        "seed": 404,
    },
    {
        "title": "Кофейня в 7 утра",
        "genre": "Lo-Fi",
        "style_tags": "lofi chillhop, warm rhodes piano, vinyl crackle, instrumental, 82 BPM",
        "lyrics": None,
        "plays": 620,
        "likes": 89,
        "seed": 505,
    },
    {
        "title": "Импульс будущего",
        "genre": "Электроника",
        "style_tags": "melodic techno, cyberpunk synth, driving bassline, 128 BPM",
        "lyrics": None,
        "plays": 890,
        "likes": 118,
        "seed": 606,
    },
]


async def seed_demo_data() -> None:
    async with async_session_factory() as db:
        count = await db.scalar(select(func.count(Track.id)))
        if count and count > 0:
            return

        author_res = await db.execute(select(User).where(User.email == "studio@melobit.local"))
        author = author_res.scalar_one_or_none()
        if not author:
            author = User(
                email="studio@melobit.local",
                username="melobit_studio",
                display_name="MeloBit Studio",
                hashed_password=hash_password("DemoPass123!"),
                token_balance=500,
                referral_code=generate_referral_code(),
            )
            db.add(author)
            await db.flush()

        for item in DEMO_TRACKS:
            wav_bytes = _synthesize_demo_wav(seed=item["seed"], duration_sec=12)
            audio_url = await storage.save_bytes("tracks", f"demo-{item['seed']}-{uuid.uuid4().hex[:6]}.wav", wav_bytes, "audio/wav")
            cover_bytes = _generate_svg_cover(item["title"], item["genre"], item["seed"])
            cover_url = await storage.save_bytes("covers", f"demo-{item['seed']}-{uuid.uuid4().hex[:6]}.svg", cover_bytes, "image/svg+xml")

            db.add(
                Track(
                    user_id=author.id,
                    title=item["title"],
                    genre=item["genre"],
                    style_tags=item["style_tags"],
                    lyrics=item["lyrics"],
                    prompt=item["title"],
                    model_version="suno_v6",
                    duration_sec=12,
                    audio_url=audio_url,
                    cover_url=cover_url,
                    is_public=True,
                    plays_count=item["plays"],
                    likes_count=item["likes"],
                    gift_recipient=item.get("gift_recipient"),
                    gift_message=item.get("gift_message"),
                )
            )
        await db.commit()
