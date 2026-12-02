#!/usr/bin/env bash
# Render start command: apply migrations, then serve the API (+ bot webhook).
set -e
alembic upgrade head
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="*"
