from datetime import datetime, timezone
import json

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import PlainTextResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.models.models import Payment, User
from app.schemas.schemas import (
    CreatePaymentRequest,
    CreatePaymentResponse,
    TariffsResponse,
)
from app.services.billing import (
    OPERATION_COSTS,
    SUBSCRIPTION_TARIFF,
    TOKEN_PACKS,
    fulfill_paid_payment,
    get_active_subscription,
    get_tariff_or_404,
)
from app.services.robokassa import build_payment_url, verify_result_signature

router = APIRouter(tags=["tariffs & payments"])


@router.get("/api/tariffs", response_model=TariffsResponse)
async def list_tariffs():
    return TariffsResponse(
        subscription=SUBSCRIPTION_TARIFF,
        token_packs=TOKEN_PACKS,
        operation_costs=OPERATION_COSTS,
        require_subscription_for_packs=settings.REQUIRE_SUBSCRIPTION_FOR_PACKS,
        sandbox_enabled=settings.ALLOW_SANDBOX_PAYMENTS,
        payment_provider="Robokassa",
    )


@router.post("/api/payments/create", response_model=CreatePaymentResponse)
async def create_payment(
    req: CreatePaymentRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    tariff = get_tariff_or_404(req.tariff_code)

    # Discounted token packs require an active subscription; single trial pack (requires_subscription=False) is open to all
    if tariff.kind == "token_pack" and tariff.requires_subscription and settings.REQUIRE_SUBSCRIPTION_FOR_PACKS:
        active_sub = await get_active_subscription(db, user.id)
        if not active_sub:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Покупка выгодных пакетов токенов доступна после оформления подписки PRO (399 ₽/мес).",
            )

    is_recurring = tariff.kind == "subscription"
    payment = Payment(
        user_id=user.id,
        tariff_code=tariff.code,
        payment_type="subscription" if is_recurring else "token_pack",
        amount_rub=tariff.price_rub,
        tokens_amount=tariff.tokens,
        status="pending",
        provider="robokassa",
        is_recurring_init=is_recurring,
    )
    db.add(payment)
    await db.commit()
    await db.refresh(payment)

    desc = (
        f"{settings.APP_NAME}: {tariff.name} ({tariff.tokens} токенов)"
        if not is_recurring
        else f"{settings.APP_NAME}: {tariff.name} — подписка на 30 дней ({tariff.tokens} токенов)"
    )

    payment_url = build_payment_url(
        inv_id=payment.inv_id,
        amount_rub=payment.amount_rub,
        description=desc,
        user_email=user.email,
        user_id=user.id,
        tariff_code=tariff.code,
        is_recurring=is_recurring,
    )

    sandbox_url = (
        f"/api/payments/sandbox/{payment.inv_id}/confirm"
        if settings.ALLOW_SANDBOX_PAYMENTS
        else None
    )

    return CreatePaymentResponse(
        inv_id=payment.inv_id,
        payment_url=payment_url,
        amount_rub=payment.amount_rub,
        tokens_amount=payment.tokens_amount,
        tariff_code=tariff.code,
        is_test=settings.ROBOKASSA_IS_TEST,
        sandbox_confirm_url=sandbox_url,
    )


@router.api_route("/api/payments/robokassa/result", methods=["POST", "GET"], response_class=PlainTextResponse)
async def robokassa_result_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """Robokassa server-to-server ResultURL callback. Must respond with 'OK{InvId}'."""
    params: dict[str, str] = {}
    if request.method == "POST":
        form = await request.form()
        params = {k: str(v) for k, v in form.items()}
    if not params:
        params = {k: str(v) for k, v in request.query_params.items()}

    out_sum = params.get("OutSum", "")
    inv_id_raw = params.get("InvId", "")
    signature = params.get("SignatureValue", "")

    if not out_sum or not inv_id_raw or not signature:
        raise HTTPException(status_code=400, detail="Missing Robokassa parameters")

    if not verify_result_signature(out_sum, inv_id_raw, signature, params):
        raise HTTPException(status_code=400, detail="Invalid Robokassa signature")

    try:
        inv_id = int(inv_id_raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid InvId") from exc

    payment = await db.get(Payment, inv_id)
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")

    if abs(float(out_sum) - float(payment.amount_rub)) > 0.01:
        raise HTTPException(status_code=400, detail="OutSum mismatch")

    await fulfill_paid_payment(db, payment, raw_payload=json.dumps(params, ensure_ascii=False))
    return PlainTextResponse(content=f"OK{inv_id}")


@router.post("/api/payments/sandbox/{inv_id}/confirm")
async def confirm_sandbox_payment(
    inv_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Dev/demo endpoint to emulate successful Robokassa payment locally without real card charges."""
    if not settings.ALLOW_SANDBOX_PAYMENTS:
        raise HTTPException(status_code=403, detail="Sandbox payments are disabled in production")

    payment = await db.get(Payment, inv_id)
    if not payment or payment.user_id != user.id:
        raise HTTPException(status_code=404, detail="Платёж не найден")

    await fulfill_paid_payment(db, payment, raw_payload='{"sandbox": true}')
    await db.refresh(user)
    return {
        "status": "paid",
        "inv_id": payment.inv_id,
        "tokens_added": payment.tokens_amount,
        "new_balance": user.token_balance,
    }


@router.post("/api/subscription/cancel")
async def cancel_subscription(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sub = await get_active_subscription(db, user.id)
    if not sub:
        raise HTTPException(status_code=404, detail="Активная подписка не найдена")
    sub.auto_renew = False
    sub.status = "canceled"
    sub.canceled_at = datetime.now(timezone.utc)
    await db.commit()
    return {
        "status": "canceled",
        "message": "Автопродление отключено. Токены остаются на балансе, доступ действует до конца оплаченного периода.",
        "current_period_end": sub.current_period_end,
    }
