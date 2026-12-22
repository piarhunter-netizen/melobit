#!/usr/bin/env bash
set -euo pipefail

echo "=== MeloBit VPS Setup (Ubuntu 22.04 / 24.04) ==="

if [ "$EUID" -ne 0 ]; then
  echo "Запустите скрипт от root: sudo bash deploy/setup-vps.sh"
  exit 1
fi

# 1. Update & install Docker + Compose plugin
apt-get update -y
apt-get install -y ca-certificates curl gnupg ufw openssl

if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
fi

# 2. Firewall
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# 3. Ensure .env exists with secure random secrets
if [ ! -f .env ]; then
  cp .env.example .env
  RAND_SECRET=$(openssl rand -hex 32)
  RAND_PG=$(openssl rand -hex 16)
  sed -i "s|CHANGE_ME_TO_LONG_RANDOM_STRING_AT_LEAST_32_CHARS|${RAND_SECRET}|g" .env
  echo "POSTGRES_PASSWORD=${RAND_PG}" >> .env
  echo "Создан .env с безопасными ключами. Обязательно пропишите APP_BASE_URL, ROBOKASSA_* и KIE_API_KEY!"
fi

# 4. Build & start full stack
docker compose up -d --build

echo ""
echo "=== Готово! Сервис запущен на порту 80 ==="
echo "Проверка здоровья API: curl http://localhost/api/health"
echo "Логи: docker compose logs -f"
