from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field


# --- Auth ---
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    display_name: str = Field(min_length=2, max_length=80)
    referral_code: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class SubscriptionOut(BaseModel):
    id: str
    plan_code: str
    status: str
    price_rub: int
    tokens_per_period: int
    current_period_end: datetime
    auto_renew: bool

    model_config = {"from_attributes": True}


class UserOut(BaseModel):
    id: str
    email: str
    username: str
    display_name: str
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    banner_style: Optional[str] = "sunset"
    token_balance: int
    referral_code: str
    has_active_subscription: bool = False
    is_admin: bool = False
    subscription: Optional[SubscriptionOut] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ProfileUpdateRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    bio: Optional[str] = Field(default=None, max_length=400)
    banner_style: Optional[str] = Field(default=None, max_length=64)


class PublicProfileOut(BaseModel):
    id: str
    username: str
    display_name: str
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    banner_style: str = "sunset"
    is_pro: bool = False
    tracks_count: int = 0
    total_plays: int = 0
    total_likes: int = 0
    followers_count: int = 0
    following_count: int = 0
    comments_count: int = 0
    is_following: bool = False
    is_me: bool = False
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Tariffs & Payments ---
class TariffItemOut(BaseModel):
    code: str
    name: str
    kind: Literal["subscription", "token_pack"]
    price_rub: int
    tokens: int
    generations_approx: int
    tracks_approx: int
    price_per_token: float
    discount_percent: int = 0
    badge: Optional[str] = None
    requires_subscription: bool = False
    description: str


class OperationCostOut(BaseModel):
    mode: str
    label: str
    tokens: int
    variants: int
    description: str


class TariffsResponse(BaseModel):
    subscription: TariffItemOut
    token_packs: list[TariffItemOut]
    operation_costs: list[OperationCostOut]
    require_subscription_for_packs: bool
    sandbox_enabled: bool
    payment_provider: str = "Robokassa"


class CreatePaymentRequest(BaseModel):
    tariff_code: str


class CreatePaymentResponse(BaseModel):
    inv_id: int
    payment_url: str
    amount_rub: int
    tokens_amount: int
    tariff_code: str
    is_test: bool
    sandbox_confirm_url: Optional[str] = None


class TokenTransactionOut(BaseModel):
    id: str
    amount: int
    balance_after: int
    kind: str
    reference_id: Optional[str] = None
    description: str
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Studio & Generation ---
GenerationMode = Literal[
    "simple",
    "custom",
    "ai_chat",
    "cover",
    "extend",
    "sound",
    "add_vocals",
    "add_instrumental",
    "split_stems",
    "convert_wav",
]


class GenerateTrackRequest(BaseModel):
    mode: GenerationMode = "simple"
    model_version: str = "suno_v6"
    prompt: str = Field(default="", max_length=2000)
    lyrics: Optional[str] = Field(default=None, max_length=5000)
    style_tags: Optional[str] = Field(default=None, max_length=500)
    excluded_styles: Optional[str] = Field(default=None, max_length=250)
    title: Optional[str] = Field(default=None, max_length=160)
    genre: str = Field(default="Поп", max_length=80)
    vocal_gender: Literal["auto", "female", "male"] = "auto"
    instrumental: bool = False
    style_weight: int = Field(default=65, ge=0, le=100)
    weirdness: int = Field(default=50, ge=0, le=100)
    duration_sec: int = Field(default=150, ge=10, le=360)
    source_track_id: Optional[str] = None
    source_audio_url: Optional[str] = None
    source_audio_weight: int = Field(default=65, ge=0, le=100)
    extend_from_sec: Optional[int] = Field(default=None, ge=1, le=360)
    stem_count: Literal[2, 12] = 2
    is_public: bool = True
    gift_recipient: Optional[str] = Field(default=None, max_length=120)
    gift_message: Optional[str] = Field(default=None, max_length=1000)


class AudioUploadResponse(BaseModel):
    url: str
    filename: str
    size_bytes: int


class ChatMessageItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class StudioChatRequest(BaseModel):
    messages: list[ChatMessageItem] = Field(min_length=1, max_length=30)


class StudioChatDraft(BaseModel):
    title: str
    genre: str
    style_tags: str
    lyrics: str
    vocal_gender: Literal["auto", "female", "male"] = "auto"
    gift_recipient: Optional[str] = None
    gift_message: Optional[str] = None


class StudioChatResponse(BaseModel):
    reply: str
    draft: Optional[StudioChatDraft] = None


class LyricsAssistRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=1000)
    genre: str = "Поп"
    mood: str = "Энергичное"
    occasion: Optional[str] = None
    language: str = "Русский"


class LyricsAssistResponse(BaseModel):
    title: str
    style_tags: str
    lyrics: str


class StressCheckRequest(BaseModel):
    lyrics: str = Field(min_length=2, max_length=5000)


class StressCheckResponse(BaseModel):
    annotated_lyrics: str
    notes: list[str]


class TrackAuthorOut(BaseModel):
    id: str
    username: str
    display_name: str
    avatar_url: Optional[str] = None
    followers_count: int = 0
    is_following: bool = False


class ReportTrackRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class TrackOut(BaseModel):
    id: str
    job_id: Optional[str] = None
    title: str
    genre: str
    style_tags: str
    lyrics: Optional[str] = None
    prompt: str
    model_version: str
    duration_sec: int
    audio_url: str
    wav_url: Optional[str] = None
    cover_url: Optional[str] = None
    is_public: bool
    plays_count: int
    likes_count: int
    liked_by_me: bool = False
    gift_recipient: Optional[str] = None
    gift_message: Optional[str] = None
    author: TrackAuthorOut
    created_at: datetime


class GenerationJobOut(BaseModel):
    id: str
    mode: str
    model_version: str
    title: Optional[str]
    prompt: str
    tokens_cost: int
    status: str
    provider_used: Optional[str]
    error_message: Optional[str]
    tracks: list[TrackOut] = []
    created_at: datetime
    completed_at: Optional[datetime] = None


class CommentCreateRequest(BaseModel):
    content: str = Field(min_length=1, max_length=1000)


class CommentOut(BaseModel):
    id: str
    content: str
    author: TrackAuthorOut
    created_at: datetime
