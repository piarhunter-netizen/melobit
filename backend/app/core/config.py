from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Core app
    APP_NAME: str = "MeloBit"
    APP_DOMAIN: str = "localhost"
    APP_BASE_URL: str = "http://localhost:3000"
    API_BASE_URL: str = "http://localhost:8000"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str = "dev-super-secret-change-in-production-32chars"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Database & Redis
    DATABASE_URL: str = "sqlite+aiosqlite:///./melobit.db"
    REDIS_URL: str = "redis://localhost:6379/0"

    # Storage
    STORAGE_BACKEND: str = "local"  # "local" or "s3"
    LOCAL_MEDIA_DIR: str = "./media"
    S3_ENDPOINT_URL: str = ""
    S3_ACCESS_KEY: str = ""
    S3_SECRET_KEY: str = ""
    S3_BUCKET_NAME: str = "melobit-media"
    S3_PUBLIC_BASE_URL: str = ""

    # AI Music Providers (failover router)
    MUSIC_PROVIDER_MODE: str = "mock"  # "mock" or "live"
    MUSIC_PROVIDER_ORDER: str = "kie,sunoapi,mureka"
    KIE_API_KEY: str = ""
    KIE_API_BASE_URL: str = "https://api.kie.ai/api/v1"
    SUNOAPI_API_KEY: str = ""
    SUNOAPI_API_BASE_URL: str = "https://api.sunoapi.org/api/v1"
    MUREKA_API_KEY: str = ""
    MUREKA_API_BASE_URL: str = "https://api.mureka.ai/v1"

    # OpenRouter LLM (lyrics, stress check, AI chat)
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_MODEL: str = "google/gemini-2.5-flash"
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"

    # Robokassa
    ROBOKASSA_MERCHANT_LOGIN: str = "demo_shop"
    ROBOKASSA_PASSWORD_1: str = "demo_pass_1"
    ROBOKASSA_PASSWORD_2: str = "demo_pass_2"
    ROBOKASSA_TEST_PASSWORD_1: str = "test_pass_1"
    ROBOKASSA_TEST_PASSWORD_2: str = "test_pass_2"
    ROBOKASSA_IS_TEST: bool = True
    ROBOKASSA_HASH_ALGO: str = "sha256"  # md5 or sha256
    ROBOKASSA_TAX_SYSTEM: str = "usn_income"
    ROBOKASSA_VAT: str = "none"
    ALLOW_SANDBOX_PAYMENTS: bool = True

    # Billing rules (paid-only by default — no free welcome tokens)
    REQUIRE_SUBSCRIPTION_FOR_PACKS: bool = True
    WELCOME_FREE_TOKENS: int = 0
    MAX_FREE_WELCOME_PER_IP: int = 1
    REFERRAL_BONUS_TOKENS: int = 12

    # OAuth
    YANDEX_CLIENT_ID: str = ""
    YANDEX_CLIENT_SECRET: str = ""
    VK_CLIENT_ID: str = ""
    VK_CLIENT_SECRET: str = ""
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_BOT_USERNAME: str = ""

    # Admin access (comma-separated emails with /admin access)
    ADMIN_EMAILS: str = ""

    # Legal
    LEGAL_ENTITY_NAME: str = "ИП Иванов Иван Иванович"
    LEGAL_INN: str = "000000000000"
    LEGAL_EMAIL: str = "support@example.com"

    @property
    def provider_order(self) -> List[str]:
        return [p.strip().lower() for p in self.MUSIC_PROVIDER_ORDER.split(",") if p.strip()]

    @property
    def media_path(self) -> Path:
        p = Path(self.LOCAL_MEDIA_DIR).resolve()
        p.mkdir(parents=True, exist_ok=True)
        (p / "tracks").mkdir(parents=True, exist_ok=True)
        (p / "covers").mkdir(parents=True, exist_ok=True)
        (p / "uploads").mkdir(parents=True, exist_ok=True)
        return p


settings = Settings()
