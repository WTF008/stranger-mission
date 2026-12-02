# STRANGER MISSION — Telegram Mini App

Bir-birini tanimaydigan yoshlarni shahar bo‘ylab jamoaviy missiyalarda birlashtiradigan Telegram Mini App.
Texnik topshiriq (v1.1) asosida: 1-sprint (kirish, onboarding) va o‘yin sikli (missiyalar, jamoa, clue, chat, javob, XP).

## O‘yin sikli

1. Admin missiya yaratadi (rollar va maxfiy clue’lar bilan) va e’lon qiladi. Demo: **Hidden Bukhara** (javob kodi `KALON`).
2. O‘yinchi missiyani tanlaydi, xohlagan jamoa hajmini ko‘rsatib navbatga qo‘shiladi.
3. **Matching** (TZ 5-bo‘lim): avval birga o‘ynamaganlik 30%, qiziqishlar mosligi 20%, xilma-xillik 30%, kutish vaqti 20%.
   Navbatda maqsadli hajm to‘lsa jamoa darhol tuziladi; `MATCH_WAIT_SECONDS` o‘tgach kamida `min` kishi bilan ham tuziladi; admin «Hozir jamoa tuzish» tugmasi bilan majburan tuza oladi.
   Atomiklik: missiya qatori `SELECT … FOR UPDATE` bilan qulflanadi, bir foydalanuvchining bitta navbat va bitta faol jamoasi partial unique index bilan kafolatlanadi.
4. **Team Leader ovozi** (TZ 5.1): har kim bir marta ovoz beradi; teng ovoz yoki vaqt tugasa — navbatga birinchi kelgan. Leader chiqib ketsa, qayta ovoz.
5. **Tayyorlik**: hamma «Tayyorman» desa missiya o‘zi boshlanadi, Leader istalgan payt boshlay oladi.
6. **Clue’lar** missiya boshlanganda ochiladi; har kim o‘z clue’ini jamoaga ko‘rsatishi mumkin. Chiqib ketgan a’zoning clue’lari jamoaga ochiladi.
7. **Chat**: WebSocket (`/ws/v1/teams/{id}`), REST zaxira bilan.
8. **Javob**: Leader topshiradi. `code` — avtomatik tekshiruv va urinishlar limiti; `manual` — admin tasdiqlaydi yoki izoh bilan rad etadi.
9. **XP va badge**: First Mission, Stranger Friend, Perfect Team, Team Leader. Bot muhim voqealarda xabar yuboradi.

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
| GET | `/api/v1/users/me/stats` | Missiyalar, jamoalar, badge’lar |
| GET | `/api/v1/missions` | E’lon qilingan missiyalar |
| GET | `/api/v1/missions/{id}` | Missiya tafsiloti |
| GET | `/api/v1/missions/me/state` | O‘yinchi holati: idle / waiting / in_team |
| POST | `/api/v1/missions/{id}/join` | Navbatga qo‘shilish |
| DELETE | `/api/v1/missions/queue` | Navbatdan chiqish |
| GET | `/api/v1/teams/me`, `/api/v1/teams/{id}` | Jamoa holati (a’zolar, ovoz, clue, urinishlar) |
| POST | `/api/v1/teams/{id}/vote` · `/ready` · `/start` · `/leave` | Jamoa amallari |
| GET/POST | `/api/v1/teams/{id}/messages` | Chat |
| POST | `/api/v1/teams/{id}/clues/{clue_id}/reveal` | Clue’ni jamoaga ko‘rsatish |
| POST | `/api/v1/teams/{id}/submissions` | Javob topshirish |
| WS | `/ws/v1/teams/{id}?token=…` | Real-time eventlar |
| * | `/api/v1/admin/...` | Missiya CRUD, e’lon/yopish, navbat, match-now, jamoalar, javoblar, statistika |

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
| `ADMIN_TELEGRAM_IDS` | Admin Telegram ID’lari, vergul bilan (botga `/myid` yuborib bilish mumkin) |
| `MATCH_WAIT_SECONDS` | Kichikroq jamoa tuzilishigacha kutish (standart 180) |
| `LEADER_VOTE_SECONDS` | Team Leader ovozi vaqti (standart 180) |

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
echo "VITE_DEV_AUTH=true" >> .env.local   # brauzerda Telegramsiz kirish; ?dev=2, ?dev=3 — boshqa test foydalanuvchilar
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
