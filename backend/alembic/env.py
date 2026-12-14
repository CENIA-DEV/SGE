"""Alembic environment — sync migrations against async app URL.

Uses psycopg (sync) by rewriting ``postgresql+asyncpg://`` →
``postgresql+psycopg://`` so ``alembic upgrade`` works from CLI and from
app startup without nested event loops.
"""

from __future__ import annotations

from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

from alembic import context

# Import models so Base.metadata is fully populated for autogenerate.
from app.core.config import get_settings  # noqa: E402
from app.db import (  # noqa: E402, F401
    AccessToken,
    Base,
    EvaluationProcess,
    Guideline,
    User,
    WorkGroup,
    WorkGroupManager,
    WorkGroupMember,
)

config = context.config

# Migrations also run inside the app at startup; keep the app and uvicorn
# loggers alive, otherwise request errors are never logged.
if config.config_file_name is not None:
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata


def to_sync_url(url: str) -> str:
    """Convert the app async URL to a sync driver Alembic can use."""
    if url.startswith("postgresql+asyncpg://"):
        return url.replace("postgresql+asyncpg://", "postgresql+psycopg://", 1)
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg://", 1)
    return url


settings = get_settings()
config.set_main_option("sqlalchemy.url", to_sync_url(settings.database_url))


def run_migrations_offline() -> None:
    """Run migrations without a live DB connection (SQL script mode)."""
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        compare_server_default=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations against a live database."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            compare_server_default=True,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
