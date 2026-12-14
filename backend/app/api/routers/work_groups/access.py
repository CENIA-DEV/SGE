"""Work group permission and access checks."""

from __future__ import annotations

import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import User, WorkGroup, WorkGroupManager, WorkGroupMember
from app.services.access import admin_has_global_process_access


def can_view_work_groups(actor: User) -> bool:
    return bool(
        actor.is_superuser
        or actor.can_manage_work_groups
        or actor.can_view_all_work_groups
    )


def can_manage_work_groups(actor: User) -> bool:
    return bool(actor.is_superuser or actor.can_manage_work_groups)


def require_view(actor: User) -> None:
    if not can_view_work_groups(actor):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permiso para ver grupos de trabajo.",
        )


def require_manage(actor: User) -> None:
    if not can_manage_work_groups(actor):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permiso para administrar grupos de trabajo.",
        )


async def is_group_manager(
    session: AsyncSession, group_id: uuid.UUID, user_id: uuid.UUID
) -> bool:
    result = await session.execute(
        select(WorkGroupManager.id).where(
            WorkGroupManager.group_id == group_id,
            WorkGroupManager.user_id == user_id,
        )
    )
    return result.scalar_one_or_none() is not None


async def can_access_group(
    session: AsyncSession, actor: User, group: WorkGroup
) -> bool:
    if actor.is_superuser or actor.can_view_all_work_groups:
        return True
    return await is_group_manager(session, group.id, actor.id)


async def can_manage_group(
    session: AsyncSession, actor: User, group: WorkGroup
) -> bool:
    if actor.is_superuser:
        return True
    return await is_group_manager(session, group.id, actor.id)


async def require_group_access(
    session: AsyncSession, actor: User, group: WorkGroup
) -> None:
    if not await can_access_group(session, actor, group):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Este grupo no está asignado a tu administración.",
        )


async def require_group_manage(
    session: AsyncSession, actor: User, group: WorkGroup
) -> None:
    if not await can_manage_group(session, actor, group):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No puedes administrar un grupo que no tienes asignado.",
        )


async def ensure_membership(
    session: AsyncSession, group_id: uuid.UUID, user_id: uuid.UUID
) -> None:
    result = await session.execute(
        select(WorkGroupMember.id).where(
            WorkGroupMember.group_id == group_id,
            WorkGroupMember.user_id == user_id,
        )
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No perteneces a este grupo de trabajo.",
        )


async def can_view_group_member_processes(
    session: AsyncSession, actor: User, group: WorkGroup
) -> bool:
    """Global process admins, or an administrator assigned to the group."""
    if admin_has_global_process_access(actor):
        return True
    return await is_group_manager(session, group.id, actor.id)
