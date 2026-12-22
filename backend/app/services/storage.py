from pathlib import Path
from typing import Optional
import uuid

import boto3
import httpx

from app.core.config import settings


class MediaStorage:
    """Unified media storage: Local filesystem for fast dev, S3/MinIO/Selectel/R2 for production."""

    def __init__(self) -> None:
        self._s3_client = None

    def _get_s3(self):
        if self._s3_client is None:
            self._s3_client = boto3.client(
                "s3",
                endpoint_url=settings.S3_ENDPOINT_URL or None,
                aws_access_key_id=settings.S3_ACCESS_KEY,
                aws_secret_access_key=settings.S3_SECRET_KEY,
            )
        return self._s3_client

    async def save_bytes(self, subdir: str, filename: str, data: bytes, content_type: str) -> str:
        key = f"{subdir.strip('/')}/{filename}"
        if settings.STORAGE_BACKEND.lower() == "s3" and settings.S3_ENDPOINT_URL:
            s3 = self._get_s3()
            s3.put_object(
                Bucket=settings.S3_BUCKET_NAME,
                Key=key,
                Body=data,
                ContentType=content_type,
                ACL="public-read",
            )
            base = settings.S3_PUBLIC_BASE_URL.rstrip("/")
            return f"{base}/{key}"

        target_dir: Path = settings.media_path / subdir
        target_dir.mkdir(parents=True, exist_ok=True)
        file_path = target_dir / filename
        file_path.write_bytes(data)
        return f"/media/{key}"

    async def download_and_store(
        self,
        remote_url: str,
        subdir: str,
        ext: str = "mp3",
        content_type: str = "audio/mpeg",
        fallback_to_remote: bool = True,
    ) -> Optional[str]:
        if not remote_url:
            return None
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        }
        for _ in range(2):
            try:
                # Force IPv4 inside Docker to avoid hung IPv6 routes to external CDNs
                transport = httpx.AsyncHTTPTransport(local_address="0.0.0.0")
                async with httpx.AsyncClient(
                    timeout=60.0,
                    follow_redirects=True,
                    headers=headers,
                    transport=transport,
                ) as client:
                    resp = await client.get(remote_url)
                    resp.raise_for_status()
                    if len(resp.content) < 512:
                        continue
                    filename = f"{uuid.uuid4()}.{ext.lstrip('.')}"
                    return await self.save_bytes(subdir, filename, resp.content, content_type)
            except Exception:
                continue
        return remote_url if fallback_to_remote else None


storage = MediaStorage()
