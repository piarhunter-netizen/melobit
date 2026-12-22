from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
import httpx
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_admin_user, is_user_admin
from app.core.config import settings
from app.core.database import get_db
from app.models.models import GenerationJob, Payment, Subscription, TokenTransaction, Track, User

router = APIRouter(prefix="/api/admin", tags=["admin"])


class AdminTokenAdjustRequest(BaseModel):
    amount: int = Field(ge=-10000, le=100000)
    reason: str = Field(default="Ручная корректировка администратором", max_length=200)


async def _fetch_kie_credits() -> Optional[float]:
    if not settings.KIE_API_KEY:
        return None
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"{settings.KIE_API_BASE_URL.rstrip('/')}/chat/credit",
                headers={"Authorization": f"Bearer {settings.KIE_API_KEY}"},
            )
            if resp.status_code == 200:
                val = resp.json().get("data")
                if val is not None:
                    return float(val)
    except Exception:
        return None
    return None


@router.get("/overview")
async def admin_overview(
    _admin: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    since_30d = now - timedelta(days=30)

    total_users = (await db.execute(select(func.count(User.id)))).scalar() or 0
    active_subs = (
        await db.execute(
            select(func.count(Subscription.id)).where(
                Subscription.status == "active",
                Subscription.current_period_end > now,
            )
        )
    ).scalar() or 0

    total_revenue = (
        await db.execute(select(func.coalesce(func.sum(Payment.amount_rub), 0)).where(Payment.status == "paid"))
    ).scalar() or 0
    revenue_30d = (
        await db.execute(
            select(func.coalesce(func.sum(Payment.amount_rub), 0)).where(
                Payment.status == "paid",
                Payment.paid_at >= since_30d,
            )
        )
    ).scalar() or 0
    paid_orders = (
        await db.execute(select(func.count(Payment.inv_id)).where(Payment.status == "paid"))
    ).scalar() or 0

    total_jobs = (await db.execute(select(func.count(GenerationJob.id)))).scalar() or 0
    completed_jobs = (
        await db.execute(select(func.count(GenerationJob.id)).where(GenerationJob.status == "completed"))
    ).scalar() or 0
    failed_jobs = (
        await db.execute(select(func.count(GenerationJob.id)).where(GenerationJob.status == "failed"))
    ).scalar() or 0
    total_tracks = (await db.execute(select(func.count(Track.id)))).scalar() or 0

    kie_credits = await _fetch_kie_credits()

    return {
        "total_users": int(total_users),
        "active_subscriptions": int(active_subs),
        "total_revenue_rub": int(total_revenue),
        "revenue_30d_rub": int(revenue_30d),
        "paid_orders": int(paid_orders),
        "total_jobs": int(total_jobs),
        "completed_jobs": int(completed_jobs),
        "failed_jobs": int(failed_jobs),
        "total_tracks": int(total_tracks),
        "kie_credits": kie_credits,
        "provider_mode": settings.MUSIC_PROVIDER_MODE,
        "welcome_free_tokens": settings.WELCOME_FREE_TOKENS,
        "sandbox_payments": settings.ALLOW_SANDBOX_PAYMENTS,
    }


@router.get("/users")
async def admin_users(
    q: str = Query(default="", max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    _admin: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(User).order_by(desc(User.created_at)).limit(limit)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = (
            select(User)
            .where(or_(User.email.ilike(like), User.username.ilike(like), User.display_name.ilike(like)))
            .order_by(desc(User.created_at))
            .limit(limit)
        )
    users = (await db.execute(stmt)).scalars().all()
    now = datetime.now(timezone.utc)

    active_sub_user_ids = set(
        (
            await db.execute(
                select(Subscription.user_id).where(
                    Subscription.status == "active",
                    Subscription.current_period_end > now,
                )
            )
        ).scalars().all()
    )

    return [
        {
            "id": u.id,
            "email": u.email,
            "username": u.username,
            "display_name": u.display_name,
            "token_balance": u.token_balance,
            "has_active_subscription": u.id in active_sub_user_ids,
            "is_admin": is_user_admin(u),
            "is_active": u.is_active,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.post("/users/{user_id}/tokens")
async def admin_adjust_tokens(
    user_id: str,
    req: AdminTokenAdjustRequest,
    admin: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db),
):
    if req.amount == 0:
        raise HTTPException(status_code=400, detail="Сумма изменения не может быть 0")
    target = await db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=404, detail="Пользователь не найден")

    new_balance = max(0, target.token_balance + req.amount)
    delta = new_balance - target.token_balance
    target.token_balance = new_balance

    tx = TokenTransaction(
        user_id=target.id,
        amount=delta,
        balance_after=new_balance,
        kind="admin_adjustment",
        reference_id=admin.id,
        description=req.reason.strip() or "Корректировка администратором",
    )
    db.add(tx)
    await db.commit()
    return {"user_id": target.id, "token_balance": new_balance, "delta": delta}


@router.get("/payments")
async def admin_payments(
    limit: int = Query(default=50, ge=1, le=200),
    _admin: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(Payment, User.email)
            .join(User, User.id == Payment.user_id)
            .order_by(desc(Payment.created_at))
            .limit(limit)
        )
    ).all()
    return [
        {
            "inv_id": p.inv_id,
            "user_email": email,
            "tariff_code": p.tariff_code,
            "payment_type": p.payment_type,
            "amount_rub": p.amount_rub,
            "tokens_amount": p.tokens_amount,
            "status": p.status,
            "provider": p.provider,
            "paid_at": p.paid_at,
            "created_at": p.created_at,
        }
        for p, email in rows
    ]


@router.get("/jobs")
async def admin_jobs(
    limit: int = Query(default=50, ge=1, le=200),
    _admin: User = Depends(get_admin_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(GenerationJob, User.email)
            .join(User, User.id == GenerationJob.user_id)
            .order_by(desc(GenerationJob.created_at))
            .limit(limit)
        )
    ).all()
    return [
        {
            "id": j.id,
            "user_email": email,
            "mode": j.mode,
            "model_version": j.model_version,
            "title": j.title or j.prompt[:40],
            "tokens_cost": j.tokens_cost,
            "status": j.status,
            "provider_used": j.provider_used,
            "error_message": j.error_message,
            "created_at": j.created_at,
        }
        for j, email in rows
    ]
