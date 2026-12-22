from contextlib import asynccontextmanager

from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import admin, auth, profile, studio, tariffs, tracks, users
from app.core.config import settings
from app.core.database import init_db
from app.core.security import decode_access_token
from app.services.seed import seed_demo_data
from app.services.ws_manager import ws_manager


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    await seed_demo_data()
    yield


app = FastAPI(
    title=f"{settings.APP_NAME} API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
    openapi_url="/openapi.json" if settings.DEBUG else None,
)

cors_origins = [settings.APP_BASE_URL]
if settings.DEBUG:
    cors_origins.extend(["http://localhost:3000", "http://127.0.0.1:3000"])

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(cors_origins)),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Mount local media directory with range request support (handled automatically by Starlette StaticFiles)
app.mount("/media", StaticFiles(directory=str(settings.media_path)), name="media")

app.include_router(auth.router)
app.include_router(tariffs.router)
app.include_router(studio.router)
app.include_router(tracks.router)
app.include_router(profile.router)
app.include_router(users.router)
app.include_router(admin.router)


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
    }


@app.get("/api/config/public")
async def public_config():
    return {
        "app_name": settings.APP_NAME,
        "legal_entity_name": settings.LEGAL_ENTITY_NAME,
        "legal_inn": settings.LEGAL_INN,
        "legal_email": settings.LEGAL_EMAIL,
        "provider_mode": settings.MUSIC_PROVIDER_MODE,
        "sandbox_payments": settings.ALLOW_SANDBOX_PAYMENTS,
        "welcome_free_tokens": settings.WELCOME_FREE_TOKENS,
        "referral_bonus_tokens": settings.REFERRAL_BONUS_TOKENS,
    }


@app.websocket("/ws/notifications")
async def notifications_ws(websocket: WebSocket, token: str = Query(default="")):
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        await websocket.close(code=4001)
        return
    user_id = payload["sub"]
    await ws_manager.connect(user_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(user_id, websocket)
