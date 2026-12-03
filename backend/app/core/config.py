from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    env: str = Field(default="dev", description="dev | prod")

    # Database: Neon / any PostgreSQL URL. Local default is SQLite for quick start.
    database_url: str = "sqlite+aiosqlite:///./dev.db"

    # Telegram
    bot_token: str = ""
    webhook_secret: str = ""
    webapp_url: str = ""  # Netlify URL of the Mini App
    public_api_url: str = ""  # falls back to RENDER_EXTERNAL_URL
    render_external_url: str = ""
    init_data_max_age_seconds: int = 24 * 60 * 60

    # Auth
    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    jwt_access_minutes: int = 60
    jwt_refresh_days: int = 30

    # Game
    admin_telegram_ids: str = ""  # comma separated Telegram user IDs with admin access
    match_wait_seconds: int = 180  # after this wait a smaller team (>= min size) is formed
    leader_vote_seconds: int = 180
    # Discipline: leaving the app before the mission starts
    exit_grace_seconds: int = 60
    exit_penalty_xp: int = 20
    exits_per_blacklist: int = 3
    blacklist_minutes: int = 30
    blacklists_before_block: int = 3

    # CORS: comma separated list; webapp_url is always allowed
    cors_origins: str = "http://localhost:5173"

    @property
    def admin_ids(self) -> set[int]:
        out = set()
        for part in self.admin_telegram_ids.replace(" ", "").split(","):
            if part.isdigit():
                out.add(int(part))
        return out

    @property
    def is_prod(self) -> bool:
        return self.env.lower() == "prod"

    @property
    def api_base_url(self) -> str:
        return (self.public_api_url or self.render_external_url).rstrip("/")

    @property
    def allowed_origins(self) -> list[str]:
        origins = {o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()}
        if self.webapp_url:
            origins.add(self.webapp_url.rstrip("/"))
        return sorted(origins)


def normalize_database_url(url: str) -> tuple[str, dict]:
    """Convert a plain PostgreSQL URL (e.g. from Neon) into an asyncpg URL.

    asyncpg does not understand `sslmode` / `channel_binding` query params, so they
    are removed and SSL is passed through connect_args instead. Neon pooled
    endpoints (PgBouncer) also need prepared statement caching disabled.
    """
    if url.startswith("sqlite"):
        return url, {}

    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+asyncpg://" + url[len("postgresql://"):]

    parts = urlsplit(url)
    query = dict(parse_qsl(parts.query))
    connect_args: dict = {}

    sslmode = query.pop("sslmode", None)
    query.pop("channel_binding", None)
    if sslmode and sslmode != "disable":
        connect_args["ssl"] = "require"

    host = parts.hostname or ""
    if "pooler" in host:
        import uuid

        connect_args["statement_cache_size"] = 0
        connect_args["prepared_statement_name_func"] = lambda: f"__asyncpg_{uuid.uuid4()}__"

    url = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))
    return url, connect_args


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    if s.is_prod and (s.jwt_secret == "dev-secret-change-me" or len(s.jwt_secret) < 32):
        raise RuntimeError("JWT_SECRET must be set to a random string of at least 32 characters in prod")
    if s.is_prod and s.database_url.startswith("sqlite"):
        raise RuntimeError("DATABASE_URL must point to PostgreSQL (e.g. Neon) in prod")
    return s
