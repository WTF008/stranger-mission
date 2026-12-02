import asyncio
import os
import pathlib

TEST_DB = pathlib.Path(__file__).parent / "test.db"
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{TEST_DB}"
os.environ["BOT_TOKEN"] = "123456:TEST-TOKEN"
os.environ["JWT_SECRET"] = "test-secret-that-is-long-enough-for-hs256"
os.environ["ENV"] = "dev"
os.environ["ADMIN_TELEGRAM_IDS"] = "900"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.database import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402

BOT_TOKEN = os.environ["BOT_TOKEN"]


@pytest.fixture(autouse=True)
def fresh_db():
    async def reset():
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.drop_all)
            await conn.run_sync(Base.metadata.create_all)
    asyncio.run(reset())
    yield


@pytest.fixture
def client():
    # Lifespan is not started on purpose: tests must not call the real Telegram API.
    app.state.bot = app.state.dp = app.state.bot_info = None
    return TestClient(app)


def pytest_sessionfinish(session, exitstatus):
    TEST_DB.unlink(missing_ok=True)
