import hashlib
import os

os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./test_melobit.db"
os.environ["MUSIC_PROVIDER_MODE"] = "mock"
os.environ["ALLOW_SANDBOX_PAYMENTS"] = "true"
os.environ["ROBOKASSA_IS_TEST"] = "true"
os.environ["ROBOKASSA_TEST_PASSWORD_1"] = "test_p1"
os.environ["ROBOKASSA_TEST_PASSWORD_2"] = "test_p2"
os.environ["ROBOKASSA_HASH_ALGO"] = "sha256"

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import Base, engine
from app.main import app


@pytest.fixture(scope="module", autouse=True)
async def setup_test_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    if os.path.exists("./test_melobit.db"):
        os.remove("./test_melobit.db")


@pytest.mark.asyncio
async def test_full_sunobit_billing_and_studio_flow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Register user A (referrer) & user B (referred) from distinct IPs -> 12 free tokens each
        r_a = await client.post(
            "/api/auth/register",
            json={"email": "alice@example.com", "password": "Password123", "display_name": "Алиса"},
            headers={"X-Real-IP": "203.0.113.10"},
        )
        assert r_a.status_code == 201
        alice = r_a.json()
        assert alice["user"]["token_balance"] == 12
        ref_code = alice["user"]["referral_code"]

        r_b = await client.post(
            "/api/auth/register",
            json={
                "email": "bob@example.com",
                "password": "Password123",
                "display_name": "Боб",
                "referral_code": ref_code,
            },
            headers={"X-Real-IP": "203.0.113.11"},
        )
        assert r_b.status_code == 201
        bob = r_b.json()
        assert bob["user"]["token_balance"] == 12

        # Anti-abuse: second account from same IP gets 0 free tokens
        r_dup = await client.post(
            "/api/auth/register",
            json={"email": "bob2@example.com", "password": "Password123", "display_name": "Боб 2"},
            headers={"X-Real-IP": "203.0.113.11"},
        )
        assert r_dup.status_code == 201
        assert r_dup.json()["user"]["token_balance"] == 0

        bob_headers = {"Authorization": f"Bearer {bob['access_token']}"}
        alice_headers = {"Authorization": f"Bearer {alice['access_token']}"}

        # 2. Pack purchase MUST be blocked before subscription (exact Sunobit rule)
        blocked = await client.post(
            "/api/payments/create",
            json={"tariff_code": "pack_start"},
            headers=bob_headers,
        )
        assert blocked.status_code == 403

        # 3. Create subscription payment (399 RUB -> 48 tokens)
        sub_pay = await client.post(
            "/api/payments/create",
            json={"tariff_code": "monthly_pro"},
            headers=bob_headers,
        )
        assert sub_pay.status_code == 200
        pay_data = sub_pay.json()
        inv_id = pay_data["inv_id"]
        assert "Recurring=true" in pay_data["payment_url"]
        assert "Receipt=" in pay_data["payment_url"]

        # 4. Simulate genuine Robokassa ResultURL webhook with valid SHA256 signature
        out_sum = "399.00"
        shp_tariff = "monthly_pro"
        shp_user = bob["user"]["id"]
        sign_str = f"{out_sum}:{inv_id}:test_p2:Shp_tariff={shp_tariff}:Shp_user={shp_user}"
        sig = hashlib.sha256(sign_str.encode("utf-8")).hexdigest()

        hook = await client.post(
            "/api/payments/robokassa/result",
            data={
                "OutSum": out_sum,
                "InvId": str(inv_id),
                "SignatureValue": sig,
                "Shp_tariff": shp_tariff,
                "Shp_user": shp_user,
            },
        )
        assert hook.status_code == 200
        assert hook.text == f"OK{inv_id}"

        # Verify Bob got 48 tokens (12 + 48 = 60) & active subscription
        me_bob = (await client.get("/api/auth/me", headers=bob_headers)).json()
        assert me_bob["token_balance"] == 60
        assert me_bob["has_active_subscription"] is True

        # Verify Alice got referral bonus (+12 tokens -> 24)
        me_alice = (await client.get("/api/auth/me", headers=alice_headers)).json()
        assert me_alice["token_balance"] == 24

        # 5. Now Bob CAN buy a subscriber token pack!
        pack_pay = await client.post(
            "/api/payments/create",
            json={"tariff_code": "pack_start"},
            headers=bob_headers,
        )
        assert pack_pay.status_code == 200

        # 6. Test stress-check killer feature
        stress = await client.post(
            "/api/studio/stress-check",
            json={"lyrics": "Открываю старый замок на дороге"},
            headers=bob_headers,
        )
        assert stress.status_code == 200
        assert len(stress.json()["notes"]) >= 1

        # 7. Generate song in mock studio (12 tokens -> 60 - 12 = 48)
        gen = await client.post(
            "/api/studio/generate",
            json={
                "mode": "simple",
                "prompt": "Энергичный синтвейв про ночной Петербург",
                "genre": "Электроника",
                "title": "Ночной Питер",
            },
            headers=bob_headers,
        )
        assert gen.status_code == 202
        me_bob_after = (await client.get("/api/auth/me", headers=bob_headers)).json()
        assert me_bob_after["token_balance"] == 48

        # 8. Verify ledger entries exist
        txs = (await client.get("/api/profile/transactions", headers=bob_headers)).json()
        assert len(txs) >= 3

        # 9. Test AI Chat songwriter endpoint
        chat = await client.post(
            "/api/studio/chat",
            json={"messages": [{"role": "user", "content": "Напиши поп-песню на день рождения для Максима"}]},
            headers=bob_headers,
        )
        assert chat.status_code == 200
        assert chat.json()["draft"] is not None
        assert chat.json()["draft"]["title"]

        # 10. Test Audio Upload + Cover generation mode
        up = await client.post(
            "/api/studio/upload-audio",
            files={"file": ("demo.wav", b"RIFF0000WAVEfmt ", "audio/wav")},
            headers=bob_headers,
        )
        assert up.status_code == 200
        uploaded_url = up.json()["url"]

        cover = await client.post(
            "/api/studio/generate",
            json={
                "mode": "cover",
                "title": "Кавер тест",
                "genre": "Рок",
                "style_tags": "rock cover, electric guitar",
                "source_audio_url": uploaded_url,
                "source_audio_weight": 70,
            },
            headers=bob_headers,
        )
        assert cover.status_code == 202
