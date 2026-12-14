"""Admin permission checks and grant resolution."""

import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import User, WorkGroupManager, WorkGroupMember
from app.schemas.admin import AdminBulkCreateUsers, AdminCreateUser
from app.schemas.common import ADMIN_PERMISSION_FIELDS
from app.services.access import admin_manages_evaluator

PERMISSION_LABELS = {
    "can_create_admins": "crear administradores",
    "can_create_evaluators": "invitar evaluadores a grupos",
    "can_manage_admin_status": "gestionar el estado de administradores",
    "can_manage_evaluator_status": "gestionar el estado de evaluadores",
    "can_edit_evaluator_profiles": "editar perfiles de evaluadores",
    "can_manage_work_groups": "crear y administrar grupos de trabajo",
    "can_view_all_work_groups": "ver todos los grupos de trabajo",
    "can_view_all_processes": "gestionar todos los procesos",
}


def has_all_admin_permissions(source: User | dict[str, bool]) -> bool:
    """All permission flags identify a platform superadmin."""
    if isinstance(source, dict):
        return all(source.get(key, False) for key in ADMIN_PERMISSION_FIELDS)
    return all(bool(getattr(source, key, False)) for key in ADMIN_PERMISSION_FIELDS)


def can_create_role(actor: User, role: str) -> bool:
    """Whether an admin is allowed to create a user with the given role."""
    if actor.is_superuser:
        return True
    if role == "admin":
        return False
    if role == "evaluador":
        return actor.can_create_evaluators
    return False


def can_manage_status(actor: User, target_role: str) -> bool:
    """Whether an admin can activate/deactivate users of the given role."""
    if actor.is_superuser:
        return True
    if target_role == "admin":
        return False
    if target_role == "evaluador":
        return actor.can_manage_evaluator_status
    return False


def can_edit_admin_permissions(actor: User) -> bool:
    """Only platform superadmins can promote or configure administrators."""
    return actor.is_superuser


def can_edit_evaluator_profile(actor: User) -> bool:
    """Whether an admin can edit another evaluator's profile fields."""
    return actor.is_superuser or actor.can_edit_evaluator_profiles


def ensure_can_create_role(actor: User, role: str) -> None:
    if not can_create_role(actor, role):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "No tienes permisos para crear administradores."
                if role == "admin"
                else "No tienes permisos para crear evaluadores."
            ),
        )


async def can_access_managed_user(
    session: AsyncSession, actor: User, target: User
) -> bool:
    """Limit group admins to evaluators in work groups they manage."""
    if actor.is_superuser:
        return True
    if target.role != "evaluador":
        return False
    return await admin_manages_evaluator(session, actor.id, target.id)


def managed_evaluator_ids_query(actor_id: uuid.UUID):
    """Subquery of evaluator user ids belonging to groups managed by actor."""
    return (
        select(WorkGroupMember.user_id)
        .join(
            WorkGroupManager,
            WorkGroupManager.group_id == WorkGroupMember.group_id,
        )
        .where(WorkGroupManager.user_id == actor_id)
    )


def resolve_granted_permissions(
    actor: User, payload: AdminCreateUser | AdminBulkCreateUsers
) -> dict[str, bool]:
    """Resolve permission flags for a new admin, enforcing grant-only-what-you-have."""
    granted: dict[str, bool] = {key: False for key in ADMIN_PERMISSION_FIELDS}
    if payload.role != "admin":
        return granted

    for key in ADMIN_PERMISSION_FIELDS:
        requested = getattr(payload, key)
        if not requested:
            continue
        if not (actor.is_superuser or getattr(actor, key)):
            label = PERMISSION_LABELS.get(key, key)
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"No puedes otorgar el permiso de {label}.",
            )
        granted[key] = True
    return granted
