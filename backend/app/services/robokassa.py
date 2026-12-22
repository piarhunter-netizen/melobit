import hashlib
import hmac
import json
from typing import Mapping, Optional
from urllib.parse import quote, urlencode

import httpx

from app.core.config import settings

ROBOKASSA_PAY_URL = "https://auth.robokassa.ru/Merchant/Index.aspx"
ROBOKASSA_RECURRING_URL = "https://auth.robokassa.ru/Merchant/Recurring"


def _hash_string(value: str) -> str:
    algo = settings.ROBOKASSA_HASH_ALGO.lower()
    if algo == "md5":
        return hashlib.md5(value.encode("utf-8")).hexdigest()
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _password_1() -> str:
    return settings.ROBOKASSA_TEST_PASSWORD_1 if settings.ROBOKASSA_IS_TEST else settings.ROBOKASSA_PASSWORD_1


def _password_2() -> str:
    return settings.ROBOKASSA_TEST_PASSWORD_2 if settings.ROBOKASSA_IS_TEST else settings.ROBOKASSA_PASSWORD_2


def build_fiscal_receipt(
    item_name: str,
    amount_rub: int,
) -> str:
    """Build 54-FZ fiscal receipt JSON string for Robokassa."""
    receipt = {
        "sno": settings.ROBOKASSA_TAX_SYSTEM,
        "items": [
            {
                "name": item_name[:128],
                "quantity": 1,
                "sum": float(f"{amount_rub:.2f}"),
                "payment_method": "full_payment",
                "payment_object": "service",
                "tax": settings.ROBOKASSA_VAT,
            }
        ],
    }
    return json.dumps(receipt, ensure_ascii=False, separators=(",", ":"))


def build_payment_url(
    inv_id: int,
    amount_rub: int,
    description: str,
    user_email: str,
    user_id: str,
    tariff_code: str,
    is_recurring: bool = False,
) -> str:
    """Generate signed Robokassa hosted checkout URL with 54-FZ receipt & optional recurring init."""
    out_sum = f"{amount_rub:.2f}"
    receipt_json = build_fiscal_receipt(description, amount_rub)
    receipt_encoded = quote(receipt_json, safe="")

    shp_params = {
        "Shp_tariff": tariff_code,
        "Shp_user": user_id,
    }
    sorted_shp = ":".join(f"{k}={shp_params[k]}" for k in sorted(shp_params.keys()))

    # Robokassa signature format with Receipt:
    # MerchantLogin:OutSum:InvId:Receipt:Password1[:Shp_...]
    sign_base = f"{settings.ROBOKASSA_MERCHANT_LOGIN}:{out_sum}:{inv_id}:{receipt_encoded}:{_password_1()}:{sorted_shp}"
    signature = _hash_string(sign_base)

    query_params: dict[str, str] = {
        "MerchantLogin": settings.ROBOKASSA_MERCHANT_LOGIN,
        "OutSum": out_sum,
        "InvId": str(inv_id),
        "Description": description,
        "Email": user_email,
        "Receipt": receipt_encoded,
        "SignatureValue": signature,
        "Culture": "ru",
        **shp_params,
    }
    if is_recurring:
        query_params["Recurring"] = "true"
    if settings.ROBOKASSA_IS_TEST:
        query_params["IsTest"] = "1"

    return f"{ROBOKASSA_PAY_URL}?{urlencode(query_params)}"


def verify_result_signature(
    out_sum: str,
    inv_id: str,
    signature_value: str,
    all_params: Mapping[str, str],
) -> bool:
    """Verify Robokassa ResultURL webhook signature using Password #2."""
    shp_keys = sorted(k for k in all_params.keys() if k.startswith("Shp_"))
    parts = [out_sum, str(inv_id), _password_2()]
    for key in shp_keys:
        parts.append(f"{key}={all_params[key]}")
    expected = _hash_string(":".join(parts)).lower()
    received = (signature_value or "").strip().lower()
    return hmac.compare_digest(expected, received)


async def charge_recurring_subscription(
    inv_id: int,
    previous_inv_id: int,
    amount_rub: int,
    description: str,
    user_id: str,
    tariff_code: str,
) -> tuple[bool, str]:
    """Initiate recurring charge via Robokassa Recurring endpoint using mother invoice ID."""
    out_sum = f"{amount_rub:.2f}"
    receipt_encoded = quote(build_fiscal_receipt(description, amount_rub), safe="")
    shp_params = {"Shp_tariff": tariff_code, "Shp_user": user_id}
    sorted_shp = ":".join(f"{k}={shp_params[k]}" for k in sorted(shp_params.keys()))

    sign_base = f"{settings.ROBOKASSA_MERCHANT_LOGIN}:{out_sum}:{inv_id}:{receipt_encoded}:{_password_1()}:{sorted_shp}"
    signature = _hash_string(sign_base)

    form_data = {
        "MerchantLogin": settings.ROBOKASSA_MERCHANT_LOGIN,
        "InvoiceID": str(inv_id),
        "PreviousInvoiceID": str(previous_inv_id),
        "Description": description,
        "OutSum": out_sum,
        "Receipt": receipt_encoded,
        "SignatureValue": signature,
        **shp_params,
    }

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(ROBOKASSA_RECURRING_URL, data=form_data)
        ok = resp.status_code == 200 and "OK" in resp.text.upper()
        return ok, resp.text[:500]
