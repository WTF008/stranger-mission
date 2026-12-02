# STRANGER MISSION — Telegram Mini App (Sprint 1)

Bir-birini tanimaydigan yoshlarni shahar bo‘ylab jamoaviy missiyalarda birlashtiradigan Telegram Mini App.
Bu repozitoriya texnik topshiriqning (v1.1) **1-sprintini** o‘z ichiga oladi.

## Sprint 1 natijasi

Foydalanuvchi botni ochadi → Mini App’ga kiradi → Telegram orqali avtomatik autentifikatsiyadan o‘tadi →
18+ tasdig‘i va profilni to‘ldiradi → Home sahifasini ko‘radi. Interfeys: o‘zbek, rus, ingliz tillarida.

| Qism | Texnologiya | Joylashuv |
|---|---|---|
| Backend API | FastAPI, SQLAlchemy 2 (async), Alembic, PyJWT | `backend/app` → Render (free) |
| Telegram bot | Aiogram 3 (webhook FastAPI ichida) | `backend/bot` → Render (API bilan bitta servis) |
| Baza | PostgreSQL | Neon (free) |
| Frontend | React, Vite, TypeScript, Tailwind CSS, TanStack Query, Zustand, React Hook Form + Zod | `frontend` → Netlify |

## API (Sprint 1)

Barcha javoblar TZ’dagi yagona formatda: `{"success": true, "data": ..., "message": "..."}`.

| Method | Endpoint | Vazifasi |
|---|---|---|
| POST | `/api/v1/auth/telegram` | initData’ni HMAC bilan tekshirish, JWT berish |
| GET | `/api/v1/auth/me` | Joriy foydalanuvchi |
| POST | `/api/v1/auth/refresh` | Tokenni yangilash |
| POST | `/api/v1/auth/logout` | Chiqish |
| GET | `/api/v1/users/me` | Profil |
| PATCH | `/api/v1/users/me` | Profil, til, 18+ tasdig‘i |
| GET | `/api/v1/users/options` | Shaharlar va qiziqishlar ro‘yxati |
| GET | `/api/v1/meta` | Bot username (Telegramdan tashqarida ochilganda) |
| POST | `/bot/webhook` | Telegram webhook (secret header bilan) |
| GET | `/api/health` | Render health check |

## Muhit o‘zgaruvchilari (Render)

| O‘zgaruvchi | Izoh |
|---|---|
| `ENV` | `prod` |
| `DATABASE_URL` | Neon connection string (o‘zgartirmasdan qo‘yiladi, `sslmode=require` bilan) |
| `BOT_TOKEN` | @BotFather tokeni — **faqat Render dashboard’da**, repoga yozilmaydi |
| `JWT_SECRET` | kamida 32 belgili tasodifiy satr |
| `WEBHOOK_SECRET` | Telegram webhook header tekshiruvi uchun tasodifiy satr |
| `WEBAPP_URL` | Netlify’dagi Mini App manzili (https) |
| `PYTHON_VERSION` | `3.12.8` |

Netlify: `VITE_API_URL` = Render servis manzili.

## Lokal ishga tushirish

```bash
# Backend (SQLite bilan, Telegramsiz dev login)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # ENV=dev
alembic upgrade head
uvicorn app.main:app --reload --port 8000
pytest -q                     # testlar

# Bot (lokalda polling rejimi, .env ichida BOT_TOKEN bo‘lishi kerak)
python -m bot.main

# Frontend
cd frontend
npm install
echo "VITE_API_URL=http://localhost:8000" > .env.local
echo "VITE_DEV_AUTH=true" >> .env.local   # brauzerda Telegramsiz kirish
npm run dev
```

## Xavfsizlik

- initData faqat serverda, Telegram’ning rasmiy HMAC algoritmi bilan tekshiriladi; `initDataUnsafe`ga ishonilmaydi.
- initData 24 soatdan eski bo‘lsa rad etiladi.
- Access va refresh tokenlar turi tekshiriladi; tokenlar faqat xotirada saqlanadi.
- `ENV=prod` rejimida dev login o‘chiq, `JWT_SECRET` va `WEBHOOK_SECRET` majburiy.
- Faqat 18+ foydalanuvchilar: onboarding’da tasdiq olinadi va keyin bekor qilib bo‘lmaydi.

## Render free rejimi haqida

- 15 daqiqa so‘rov bo‘lmasa servis uxlaydi; birinchi ochilishda 30–60 soniya kutiladi (ilova buni ko‘rsatadi).
- Bot webhook orqali ishlaydi, shuning uchun alohida worker kerak emas.
