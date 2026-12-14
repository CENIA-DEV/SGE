"""Inviting users and placing new evaluators in work groups."""

import logging
import secrets
import string
import uuid

from fastapi import HTTPException, status
from fastapi_users import BaseUserManager
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.admin.permissions import has_all_admin_permissions
from app.db import User, WorkGroup, WorkGroupManager, WorkGroupMember
from app.schemas.user import UserCreate
from app.services.email import send_welcome_email

logger = logging.getLogger("app.admin")


async def validate_evaluator_group_assignment(
    session: AsyncSession,
    actor: User,
    role: str,
    group_id: uuid.UUID | None,
) -> WorkGroup | None:
    """Require group admins to place every new evaluator in a managed group."""
    if role != "evaluador":
        return None
    if group_id is None:
        if actor.is_superuser:
            return None
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debes asignar el evaluador a uno de tus grupos de trabajo.",
        )

    group = await session.get(WorkGroup, group_id)
    if group is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Grupo de trabajo no encontrado.",
        )
    if not group.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No puedes agregar evaluadores a un grupo inactivo.",
        )
    if not actor.is_superuser:
        assignment = await session.execute(
            select(WorkGroupManager.id).where(
                WorkGroupManager.group_id == group.id,
                WorkGroupManager.user_id == actor.id,
            )
        )
        if assignment.scalar_one_or_none() is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Solo puedes asignar evaluadores a grupos que administras.",
            )
    return group


async def add_evaluator_to_group(
    session: AsyncSession,
    user: User,
    group: WorkGroup | None,
    actor: User,
) -> None:
    if group is None:
        return
    session.add(
        WorkGroupMember(
            group_id=group.id,
            user_id=user.id,
            added_by_id=actor.id,
        )
    )
    await session.commit()


def generate_temp_password(length: int = 12) -> str:
    """Generate a random temporary password (letters + digits)."""
    alphabet = string.ascii_letters + string.digits
    # Guarantee at least one letter and one digit.
    while True:
        password = "".join(secrets.choice(alphabet) for _ in range(length))
        if any(c.isalpha() for c in password) and any(c.isdigit() for c in password):
            return password


def placeholder_name_from_email(email: str) -> str:
    """Derive a temporary display name from the email local-part."""
    local = email.split("@", 1)[0].strip()
    if not local:
        return "Usuario invitado"
    parts = [p for p in local.replace(".", " ").replace("_", " ").split() if p]
    if not parts:
        return "Usuario invitado"
    return " ".join(part.capitalize() for part in parts)


async def invite_user(
    *,
    email: str,
    role: str,
    granted: dict[str, bool],
    actor: User,
    user_manager: BaseUserManager,
) -> User:
    """Create one invited user and send the welcome email."""
    temporary_password = generate_temp_password()
    user_create = UserCreate(
        email=email,
        password=temporary_password,
        name=placeholder_name_from_email(email),
        role=role,
        is_superuser=(role == "admin" and has_all_admin_permissions(granted)),
        is_verified=True,
        must_complete_profile=True,
        created_by_id=actor.id,
        created_by_name=actor.name,
        **granted,
    )
    user = await user_manager.create(user_create, safe=False)
    try:
        await send_welcome_email(
            to=user.email,
            role=user.role,
            temporary_password=temporary_password,
        )
    except Exception:  # noqa: BLE001 - don't fail creation if email breaks
        logger.exception("Failed to send welcome email to %s", user.email)
    return user
