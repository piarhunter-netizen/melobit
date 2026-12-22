# Руководство по запуску и деплою MeloBit

## 1. Быстрый локальный запуск (Windows / Mac / Linux)

Проект работает локально **без Docker и без платных API-ключей** (SQLite + встроенный Sandbox-генератор реального аудио + Sandbox-подтверждение оплат Robokassa).

### Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
API и Swagger-документация будут доступны на `http://localhost:8000/docs`.

### Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Сайт откроется на `http://localhost:3000`.

---

## 2. Продакшн-деплой на VPS (рекомендуется РФ-VPS для 152-ФЗ)

**Рекомендуемые параметры VPS на старт:**
- ОС: **Ubuntu 22.04 / 24.04 LTS**
- Конфигурация: **4 vCPU, 8 GB RAM, 60+ GB NVMe SSD** (Selectel / Timeweb Cloud / FirstVDS — чтобы первичная БД ПДн находилась в РФ по 152-ФЗ).
- Домен с A-записью на IP сервера.

### Команды на сервере:
```bash
git clone <ваш-репозиторий> /opt/melobit
cd /opt/melobit
cp .env.example .env
nano .env   # заполните домен, Robokassa, Kie.ai/SunoAPI, OpenRouter, реквизиты ИП
sudo bash deploy/setup-vps.sh
```

---

## 3. Подключение платежей (Robokassa — как у Sunobit)

1. Зарегистрируйте магазин в личном кабинете **Robokassa** на ИП (УСН 6%) или ООО и включите **Онлайн-чеки (Робочеки 54-ФЗ)** и **Рекуррентные платежи** (подписки).
2. В настройках магазина Robokassa укажите:
   - **Алгоритм расчёта хеша:** `SHA256`
   - **ResultURL:** `https://<ваш-домен>/api/payments/robokassa/result` (метод `POST`)
   - **SuccessURL:** `https://<ваш-домен>/tariffs?paid=1`
   - **FailURL:** `https://<ваш-домен>/tariffs?paid=0`
3. Заполните в `.env`:
   - `ROBOKASSA_MERCHANT_LOGIN`
   - `ROBOKASSA_PASSWORD_1` и `ROBOKASSA_PASSWORD_2`
   - В продакшне установите `ROBOKASSA_IS_TEST=false` и `ALLOW_SANDBOX_PAYMENTS=false`.

---

## 4. Подключение боевых AI-провайдеров (Failover Router)

Чтобы переключиться с тестового режима (`mock`) на реальную генерацию песен Suno V6:
1. Пополните баланс на **Kie.ai** (от $0.06/генерацию — основной провайдер) и/или **SunoAPI.org** (резервный).
2. Пополните **OpenRouter** ($10–20) для ИИ-генерации текстов и проверки русских ударений.
3. В `.env` задайте:
   ```env
   MUSIC_PROVIDER_MODE=live
   MUSIC_PROVIDER_ORDER=kie,sunoapi
   KIE_API_KEY=...
   SUNOAPI_API_KEY=...
   OPENROUTER_API_KEY=...
   ```
Если основной провайдер (`kie`) выдаст ошибку или таймаут, `AIMusicRouter` автоматически переключится на резервный (`sunoapi`), а при полном сбое вернёт токены пользователю на баланс.
