from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.models import User
from app.schemas.schemas import SubscriptionOut, UserOut
from app.services.billing import get_active_subscription

bearer_scheme = HTTPBearer(auto_error=False)


async def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    if not credentials:
        return None
    payload = decode_access_token(credentials.credentials)
    if not payload or not payload.get("sub"):
        return None
    user = await db.get(User, payload["sub"])
    if not user or not user.is_active:
        return None
    return user


async def get_current_user(
    user: Optional[User] = Depends(get_optional_user),
) -> User:
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Необходима авторизация",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def is_user_admin(user: User) -> bool:
    if user.is_admin:
        return True
    if settings.ADMIN_EMAILS:
        allowed = {e.strip().lower() for e in settings.ADMIN_EMAILS.split(",") if e.strip()}
        if user.email.lower() in allowed:
            return True
    return False


async def get_admin_user(
    user: User = Depends(get_current_user),
) -> User:
    if not is_user_admin(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Доступ разрешён только администратору",
        )
    return user


async def build_user_out(db: AsyncSession, user: User) -> UserOut:
    sub = await get_active_subscription(db, user.id)
    return UserOut(
        id=user.id,
        email=user.email,
        username=user.username,
        display_name=user.display_name,
        avatar_url=user.avatar_url,
        bio=user.bio,
        banner_style=user.banner_style or "sunset",
        token_balance=user.token_balance,
        referral_code=user.referral_code,
        has_active_subscription=sub is not None,
        is_admin=is_user_admin(user),
        subscription=SubscriptionOut.model_validate(sub) if sub else None,
        created_at=user.created_at,
    )
