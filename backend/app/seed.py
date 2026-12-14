"""Seed initial users (superadmin + evaluator).

Run with: ``uv run python -m app.seed``. Idempotent: re-running ensures the
users exist with the expected role.
"""

import asyncio
import contextlib
import logging

from fastapi_users.exceptions import UserNotExists

from app.core.config import get_settings
from app.db import create_db_and_tables, get_async_session, get_user_db
from app.schemas.common import ADMIN_PERMISSION_FIELDS
from app.schemas.user import UserCreate
from app.users import get_user_manager

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("app.seed")
settings = get_settings()

get_async_session_ctx = contextlib.asynccontextmanager(get_async_session)
get_user_db_ctx = contextlib.asynccontextmanager(get_user_db)
get_user_manager_ctx = contextlib.asynccontextmanager(get_user_manager)


async def seed_user(
    name: str,
    email: str,
    password: str,
    role: str,
    is_superuser: bool = False,
    can_create_admins: bool = False,
    can_create_evaluators: bool = False,
    can_manage_admin_status: bool = False,
    can_manage_evaluator_status: bool = False,
    can_edit_evaluator_profiles: bool = False,
    can_manage_work_groups: bool = False,
    can_view_all_work_groups: bool = False,
    can_view_all_processes: bool = False,
) -> None:
    permissions = {
        "can_create_admins": can_create_admins,
        "can_create_evaluators": can_create_evaluators,
        "can_manage_admin_status": can_manage_admin_status,
        "can_manage_evaluator_status": can_manage_evaluator_status,
        "can_edit_evaluator_profiles": can_edit_evaluator_profiles,
        "can_manage_work_groups": can_manage_work_groups,
        "can_view_all_work_groups": can_view_all_work_groups,
        "can_view_all_processes": can_view_all_processes,
    }

    async with get_async_session_ctx() as session:
        async with get_user_db_ctx(session) as user_db:
            async with get_user_manager_ctx(user_db) as manager:
                try:
                    existing = await manager.get_by_email(email)
                    needs_update = (
                        existing.is_superuser != is_superuser
                        or existing.role != role
                        or any(
                            getattr(existing, key) != permissions[key]
                            for key in ADMIN_PERMISSION_FIELDS
                        )
                    )
                    if needs_update:
                        existing.role = role
                        existing.is_superuser = is_superuser
                        for key, value in permissions.items():
                            setattr(existing, key, value)
                        await session.commit()
                        logger.info("Updated seed user permissions: %s", email)
                    else:
                        logger.info("Skipping seed — user already exists: %s", email)
                    return
                except UserNotExists:
                    pass

                await manager.create(
                    UserCreate(
                        name=name,
                        email=email,
                        password=password,
                        role=role,
                        is_superuser=is_superuser,
                        is_verified=True,
                        **permissions,
                    ),
                    safe=False,
                )
                logger.info("Created %s: %s", role, email)


async def main() -> None:
    # Migrations also run via the Compose `migrate` service; this keeps
    # `python -m app.seed` safe when invoked outside Docker.
    await create_db_and_tables()
    await seed_user(
        name=settings.seed_admin_name,
        email=settings.seed_admin_email,
        password=settings.seed_admin_password,
        role="admin",
        is_superuser=True,
        can_create_admins=True,
        can_create_evaluators=True,
        can_manage_admin_status=True,
        can_manage_evaluator_status=True,
        can_edit_evaluator_profiles=True,
        can_manage_work_groups=True,
        can_view_all_work_groups=True,
        can_view_all_processes=True,
    )
    await seed_user(
        name=settings.seed_evaluator_name,
        email=settings.seed_evaluator_email,
        password=settings.seed_evaluator_password,
        role="evaluador",
    )


if __name__ == "__main__":
    asyncio.run(main())
