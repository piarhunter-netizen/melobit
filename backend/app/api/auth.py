import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import build_user_out, get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    generate_referral_code,
    hash_password,
    verify_password,
)
from app.models.models import TokenTransaction, User
from app.schemas.schemas import AuthResponse, LoginRequest, RegisterRequest, UserOut
from app.services.billing import credit_tokens

router = APIRouter(prefix="/api/auth", tags=["auth"])

DISPOSABLE_EMAIL_DOMAINS = {
    "10minutemail.com",
    "10minutemail.net",
    "guerrillamail.com",
    "guerrillamail.net",
    "mailinator.com",
    "yopmail.com",
    "trashmail.com",
    "temp-mail.org",
    "tempmail.com",
    "tempmail.net",
    "sharklasers.com",
    "dropmail.me",
    "dispostable.com",
    "fakeinbox.com",
    "getnada.com",
    "mohmal.com",
    "maildrop.cc",
    "minuteinbox.com",
    "emailondeck.com",
}


def _make_username(email: str) -> str:
    prefix = re.sub(r"[^a-zA-Z0-9_]", "", email.split("@")[0])[:18].lower() or "artist"
    return f"{prefix}_{uuid.uuid4().hex[:5]}"


def _extract_client_ip(request: Request) -> str | None:
    real_ip = request.headers.get("x-real-ip")
    if real_ip and real_ip.strip():
        return real_ip.strip()[:64]
    xff = request.headers.get("x-forwarded-for")
    if xff and xff.strip():
        return xff.split(",")[0].strip()[:64]
    if request.client and request.client.host:
        return request.client.host[:64]
    return None


def _is_disposable_or_alias_email(email: str) -> bool:
    local, _, domain = email.partition("@")
    domain = domain.lower().strip()
    if domain in DISPOSABLE_EMAIL_DOMAINS:
        return True
    # Block +alias farming for free bonus (e.g. user+1@gmail.com)
    if "+" in local:
        return True
    return False


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(req: RegisterRequest, request: Request, db: AsyncSession = Depends(get_db)):
    normalized_email = req.email.strip().lower()
    exists = await db.execute(select(User).where(User.email == normalized_email))
    if exists.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Пользователь с таким email уже зарегистрирован")

    referred_by_id = None
    if req.referral_code:
        ref_res = await db.execute(
            select(User).where(User.referral_code == req.referral_code.strip().upper())
        )
        ref_user = ref_res.scalar_one_or_none()
        if ref_user:
            referred_by_id = ref_user.id

    client_ip = _extract_client_ip(request)

    # Anti-abuse check for free 12-token welcome song grant
    eligible_for_welcome = settings.WELCOME_FREE_TOKENS > 0 and not _is_disposable_or_alias_email(normalized_email)
    if eligible_for_welcome and client_ip and client_ip not in ("127.0.0.1", "localhost", "testclient"):
        prior_free_count = await db.scalar(
            select(func.count(func.distinct(User.id)))
            .join(TokenTransaction, TokenTransaction.user_id == User.id)
            .where(
                User.registration_ip == client_ip,
                TokenTransaction.kind == "welcome_bonus",
            )
        ) or 0
        if prior_free_count >= settings.MAX_FREE_WELCOME_PER_IP:
            eligible_for_welcome = False

    user = User(
        email=normalized_email,
        username=_make_username(normalized_email),
        display_name=req.display_name.strip(),
        hashed_password=hash_password(req.password),
        token_balance=0,
        referral_code=generate_referral_code(),
        referred_by_id=referred_by_id,
        registration_ip=client_ip,
    )
    db.add(user)
    await db.flush()

    if eligible_for_welcome:
        await credit_tokens(
            db=db,
            user=user,
            amount=settings.WELCOME_FREE_TOKENS,
            kind="welcome_bonus",
            description="Приветственный бонус: 1 бесплатная генерация (2 трека)",
        )

    await db.commit()
    await db.refresh(user)

    token = create_access_token(user.id)
    user_out = await build_user_out(db, user)
    return AuthResponse(access_token=token, user=user_out)


@router.post("/login", response_model=AuthResponse)
async def login(req: LoginRequest, db: AsyncSession = Depends(get_db)):
    normalized_email = req.email.strip().lower()
    res = await db.execute(select(User).where(User.email == normalized_email))
    user = res.scalar_one_or_none()
    if not user or not verify_password(req.password, user.hashed_password or ""):
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Аккаунт заблокирован")

    token = create_access_token(user.id)
    user_out = await build_user_out(db, user)
    return AuthResponse(access_token=token, user=user_out)


@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await build_user_out(db, user)


@router.get("/providers")
async def get_oauth_providers():
    """Returns configured OAuth providers (Yandex ID, VK ID, Telegram) so frontend enables active buttons."""
    return {
        "yandex": {
            "enabled": bool(settings.YANDEX_CLIENT_ID),
            "auth_url": (
                f"https://oauth.yandex.ru/authorize?response_type=code&client_id={settings.YANDEX_CLIENT_ID}"
                if settings.YANDEX_CLIENT_ID
                else None
            ),
        },
        "vk": {
            "enabled": bool(settings.VK_CLIENT_ID),
            "auth_url": (
                f"https://id.vk.com/authorize?response_type=code&client_id={settings.VK_CLIENT_ID}"
                if settings.VK_CLIENT_ID
                else None
            ),
        },
        "telegram": {
            "enabled": bool(settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_BOT_USERNAME),
            "bot_username": settings.TELEGRAM_BOT_USERNAME or None,
        },
    }
