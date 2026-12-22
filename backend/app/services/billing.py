from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.models import GenerationJob, Payment, Subscription, TokenTransaction, User
from app.schemas.schemas import OperationCostOut, TariffItemOut


SUBSCRIPTION_TARIFF = TariffItemOut(
    code="monthly_pro",
    name="Подписка PRO",
    kind="subscription",
    price_rub=399,
    tokens=48,
    generations_approx=4,
    tracks_approx=8,
    price_per_token=8.31,
    discount_percent=0,
    badge="ОСНОВНОЙ ДОСТУП",
    requires_subscription=False,
    description="48 токенов каждый месяц, доступ к выгодным пакетам токенов, приоритетная очередь и коммерческое использование. Токены не сгорают.",
)

TOKEN_PACKS: list[TariffItemOut] = [
    TariffItemOut(
        code="pack_single",
        name="Разовая генерация",
        kind="token_pack",
        price_rub=149,
        tokens=12,
        generations_approx=1,
        tracks_approx=2,
        price_per_token=12.42,
        discount_percent=0,
        badge="БЕЗ ПОДПИСКИ",
        requires_subscription=False,
        description="1 полная генерация (2 готовых варианта песни + обложки) без подписки и автосписаний.",
    ),
    TariffItemOut(
        code="pack_start",
        name="Старт",
        kind="token_pack",
        price_rub=199,
        tokens=60,
        generations_approx=5,
        tracks_approx=10,
        price_per_token=3.32,
        discount_percent=60,
        badge=None,
        requires_subscription=True,
        description="Идеально, чтобы создать несколько песен в подарок или попробовать все режимы студии.",
    ),
    TariffItemOut(
        code="pack_hit",
        name="Оптимум",
        kind="token_pack",
        price_rub=499,
        tokens=156,
        generations_approx=13,
        tracks_approx=26,
        price_per_token=3.20,
        discount_percent=62,
        badge="ХИТ",
        requires_subscription=True,
        description="Оптимальный запас токенов для регулярного творчества, Reels и экспериментов со стилями.",
    ),
    TariffItemOut(
        code="pack_plus",
        name="Плюс",
        kind="token_pack",
        price_rub=999,
        tokens=336,
        generations_approx=28,
        tracks_approx=56,
        price_per_token=2.97,
        discount_percent=64,
        badge="ПОПУЛЯРНЫЙ",
        requires_subscription=True,
        description="Выбор авторов и контент-мейкеров: хватит на целый альбом, каверы и разделение на стемы.",
    ),
    TariffItemOut(
        code="pack_premium",
        name="Премиум",
        kind="token_pack",
        price_rub=1999,
        tokens=768,
        generations_approx=64,
        tracks_approx=128,
        price_per_token=2.60,
        discount_percent=69,
        badge="МАКС. ВЫГОДА",
        requires_subscription=True,
        description="Максимальная выгода — от 15,6 ₽ за готовый трек. Токены остаются на балансе бессрочно.",
    ),
]

ALL_TARIFFS: dict[str, TariffItemOut] = {
    SUBSCRIPTION_TARIFF.code: SUBSCRIPTION_TARIFF,
    **{p.code: p for p in TOKEN_PACKS},
}

OPERATION_COSTS: list[OperationCostOut] = [
    OperationCostOut(
        mode="simple",
        label="Обычная генерация",
        tokens=12,
        variants=2,
        description="Полная песня по короткому описанию (2 варианта).",
    ),
    OperationCostOut(
        mode="custom",
        label="Расширенная студия",
        tokens=12,
        variants=2,
        description="Свой текст, теги стиля, модель Suno V6, пол вокала и слайдеры (2 варианта).",
    ),
    OperationCostOut(
        mode="ai_chat",
        label="ИИ-чат / Песня в подарок",
        tokens=12,
        variants=2,
        description="ИИ помогает написать текст, расставляет ударения и создаёт трек (2 варианта).",
    ),
    OperationCostOut(
        mode="cover",
        label="Создать кавер",
        tokens=12,
        variants=2,
        description="Переосмысление загруженной мелодии или трека в новом жанре (2 варианта).",
    ),
    OperationCostOut(
        mode="extend",
        label="Расширение трека",
        tokens=12,
        variants=2,
        description="Продление существующего трека до 4 минут с нужной секунды (2 варианта).",
    ),
    OperationCostOut(
        mode="sound",
        label="Звуки / SFX / Лупы",
        tokens=3,
        variants=1,
        description="Звуковые эффекты, эмбиент, джинглы и бесшовные лупы.",
    ),
    OperationCostOut(
        mode="add_vocals",
        label="Добавить вокал",
        tokens=12,
        variants=2,
        description="Наложение ИИ-вокала на вашу инструментальную дорожку.",
    ),
    OperationCostOut(
        mode="add_instrumental",
        label="Добавить инструментал",
        tokens=12,
        variants=2,
        description="Создание аранжировки под ваш вокал или мелодию.",
    ),
    OperationCostOut(
        mode="split_stems",
        label="Разделение на стемы",
        tokens=10,
        variants=2,
        description="Вокал + минус (10 токенов) или до 12 отдельных дорожек (50 токенов).",
    ),
    OperationCostOut(
        mode="convert_wav",
        label="Конвертация в WAV",
        tokens=1,
        variants=1,
        description="Экспорт студийного несжатого WAV 16-bit / 44.1 kHz.",
    ),
]


def get_operation_cost(mode: str, stem_count: int = 2) -> int:
    if mode == "split_stems":
        return 50 if stem_count == 12 else 10
    mapping = {item.mode: item.tokens for item in OPERATION_COSTS}
    return mapping.get(mode, 12)


def get_tariff_or_404(code: str) -> TariffItemOut:
    tariff = ALL_TARIFFS.get(code)
    if not tariff:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Тариф не найден")
    return tariff


async def get_active_subscription(db: AsyncSession, user_id: str) -> Optional[Subscription]:
    now = datetime.now(timezone.utc)
    stmt = (
        select(Subscription)
        .where(
            Subscription.user_id == user_id,
            Subscription.status.in_(["active", "canceled"]),
            Subscription.current_period_end > now,
        )
        .order_by(desc(Subscription.current_period_end))
        .limit(1)
    )
    res = await db.execute(stmt)
    return res.scalar_one_or_none()


async def credit_tokens(
    db: AsyncSession,
    user: User,
    amount: int,
    kind: str,
    description: str,
    reference_id: Optional[str] = None,
) -> TokenTransaction:
    if amount <= 0:
        raise ValueError("Credit amount must be positive")
    user.token_balance += amount
    tx = TokenTransaction(
        user_id=user.id,
        amount=amount,
        balance_after=user.token_balance,
        kind=kind,
        reference_id=reference_id,
        description=description,
    )
    db.add(tx)
    await db.flush()
    return tx


async def debit_tokens(
    db: AsyncSession,
    user: User,
    amount: int,
    kind: str,
    description: str,
    reference_id: Optional[str] = None,
) -> TokenTransaction:
    if amount <= 0:
        raise ValueError("Debit amount must be positive")
    if user.token_balance < amount:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=f"Недостаточно токенов: требуется {amount}, на балансе {user.token_balance}. Пополните баланс на странице Тарифы.",
        )
    user.token_balance -= amount
    tx = TokenTransaction(
        user_id=user.id,
        amount=-amount,
        balance_after=user.token_balance,
        kind=kind,
        reference_id=reference_id,
        description=description,
    )
    db.add(tx)
    await db.flush()
    return tx


async def refund_job_tokens(db: AsyncSession, job: GenerationJob) -> None:
    if job.tokens_refunded or job.tokens_cost <= 0:
        return
    user = await db.get(User, job.user_id)
    if not user:
        return
    await credit_tokens(
        db=db,
        user=user,
        amount=job.tokens_cost,
        kind="generation_refund",
        description=f"Автовозврат токенов за неудавшуюся генерацию ({job.mode})",
        reference_id=job.id,
    )
    job.tokens_refunded = True
    await db.flush()


async def fulfill_paid_payment(db: AsyncSession, payment: Payment, raw_payload: str = "") -> bool:
    """Idempotent payment fulfillment: activates subscription, credits tokens, triggers referral bonus."""
    if payment.status == "paid":
        return False

    user = await db.get(User, payment.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Пользователь платежа не найден")

    now = datetime.now(timezone.utc)
    payment.status = "paid"
    payment.paid_at = now
    if raw_payload:
        payment.external_payload = raw_payload[:4000]

    if payment.payment_type in ("subscription", "recurring_renewal"):
        existing_sub = await get_active_subscription(db, user.id)
        if existing_sub:
            base_end = max(existing_sub.current_period_end, now)
            existing_sub.current_period_end = base_end + timedelta(days=30)
            existing_sub.status = "active"
            existing_sub.auto_renew = True
            existing_sub.canceled_at = None
            if payment.is_recurring_init:
                existing_sub.robokassa_mother_inv_id = payment.inv_id
        else:
            sub = Subscription(
                user_id=user.id,
                plan_code=payment.tariff_code,
                status="active",
                price_rub=payment.amount_rub,
                tokens_per_period=payment.tokens_amount,
                robokassa_mother_inv_id=payment.inv_id if payment.is_recurring_init else None,
                started_at=now,
                current_period_end=now + timedelta(days=30),
                auto_renew=True,
            )
            db.add(sub)

        await credit_tokens(
            db=db,
            user=user,
            amount=payment.tokens_amount,
            kind="subscription_grant",
            description=f"Начисление по подписке PRO (счёт #{payment.inv_id})",
            reference_id=str(payment.inv_id),
        )
    else:
        tariff = ALL_TARIFFS.get(payment.tariff_code)
        pack_name = tariff.name if tariff else payment.tariff_code
        await credit_tokens(
            db=db,
            user=user,
            amount=payment.tokens_amount,
            kind="pack_purchase",
            description=f"Покупка пакета «{pack_name}» (счёт #{payment.inv_id})",
            reference_id=str(payment.inv_id),
        )

    # Referral bonus on first paid order (viral growth advantage over Sunobit)
    if user.referred_by_id and not user.referral_rewarded:
        referrer = await db.get(User, user.referred_by_id)
        if referrer and settings.REFERRAL_BONUS_TOKENS > 0:
            await credit_tokens(
                db=db,
                user=referrer,
                amount=settings.REFERRAL_BONUS_TOKENS,
                kind="referral_bonus",
                description=f"Реферальный бонус за друга {user.display_name}",
                reference_id=user.id,
            )
            user.referral_rewarded = True

    await db.commit()
    return True
