"""Work group loading, validation and serialization helpers."""

from __future__ import annotations

import uuid

from fastapi import HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import User, WorkGroup, WorkGroupManager, WorkGroupMember
from app.schemas.work_group import (
    WorkGroupManagerRead,
    WorkGroupMemberRead,
    WorkGroupRead,
)


def normalize_name(name: str) -> str:
    cleaned = name.strip()
    if not cleaned:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El nombre del grupo es obligatorio.",
        )
    return cleaned[:160]


def normalize_description(description: str | None) -> str | None:
    if description is None:
        return None
    cleaned = description.strip()
    return cleaned or None


async def get_creator_name(
    session: AsyncSession, created_by_id: uuid.UUID | None
) -> str | None:
    if not created_by_id:
        return None
    result = await session.execute(select(User.name).where(User.id == created_by_id))
    return result.scalar_one_or_none()


async def member_count_map(
    session: AsyncSession, group_ids: list[uuid.UUID]
) -> dict[uuid.UUID, int]:
    if not group_ids:
        return {}
    result = await session.execute(
        select(WorkGroupMember.group_id, func.count())
        .where(WorkGroupMember.group_id.in_(group_ids))
        .group_by(WorkGroupMember.group_id)
    )
    return {row[0]: int(row[1]) for row in result.all()}


async def load_managers(
    session: AsyncSession, group_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[WorkGroupManagerRead]]:
    if not group_ids:
        return {}
    result = await session.execute(
        select(WorkGroupManager, User)
        .join(User, User.id == WorkGroupManager.user_id)
        .where(WorkGroupManager.group_id.in_(group_ids))
        .order_by(User.name.asc())
    )
    managers: dict[uuid.UUID, list[WorkGroupManagerRead]] = {
        group_id: [] for group_id in group_ids
    }
    for assignment, user in result.all():
        managers.setdefault(assignment.group_id, []).append(
            WorkGroupManagerRead(
                user_id=user.id,
                email=user.email,
                name=user.name,
                is_superuser=bool(user.is_superuser),
            )
        )
    return managers


async def serialize_group(
    session: AsyncSession,
    group: WorkGroup,
    count: int | None = None,
    managers: list[WorkGroupManagerRead] | None = None,
) -> WorkGroupRead:
    if count is None:
        counts = await member_count_map(session, [group.id])
        count = counts.get(group.id, 0)
    if managers is None:
        manager_map = await load_managers(session, [group.id])
        managers = manager_map.get(group.id, [])
    return WorkGroupRead(
        id=group.id,
        name=group.name,
        description=group.description,
        created_at=group.created_at,
        created_by_id=group.created_by_id,
        created_by_name=await get_creator_name(session, group.created_by_id),
        managers=managers,
        is_active=group.is_active,
        member_count=count,
    )


async def load_members(
    session: AsyncSession, group_id: uuid.UUID
) -> list[WorkGroupMemberRead]:
    result = await session.execute(
        select(WorkGroupMember, User)
        .join(User, User.id == WorkGroupMember.user_id)
        .where(WorkGroupMember.group_id == group_id)
        .order_by(User.name.asc())
    )
    rows = result.all()
    adder_ids = {m.added_by_id for m, _ in rows if m.added_by_id}
    adder_names: dict[uuid.UUID, str] = {}
    if adder_ids:
        adders = await session.execute(
            select(User.id, User.name).where(User.id.in_(adder_ids))
        )
        adder_names = {row[0]: row[1] for row in adders.all()}

    members: list[WorkGroupMemberRead] = []
    for membership, user in rows:
        members.append(
            WorkGroupMemberRead(
                id=membership.id,
                user_id=user.id,
                email=user.email,
                name=user.name,
                added_at=membership.added_at,
                added_by_id=membership.added_by_id,
                added_by_name=(
                    adder_names.get(membership.added_by_id)
                    if membership.added_by_id
                    else None
                ),
            )
        )
    return members


async def get_group_or_404(session: AsyncSession, group_id: uuid.UUID) -> WorkGroup:
    group = await session.get(WorkGroup, group_id)
    if not group:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Grupo de trabajo no encontrado.",
        )
    return group


async def validate_group_managers(
    session: AsyncSession,
    manager_ids: list[uuid.UUID],
    *,
    current_group_id: uuid.UUID | None = None,
) -> list[User]:
    unique_ids = list(dict.fromkeys(manager_ids))
    if not unique_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debes asignar al menos un administrador al grupo.",
        )

    managers: list[User] = []
    for manager_id in unique_ids:
        manager = await session.get(User, manager_id)
        if not manager or manager.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Solo puedes asignar administradores de plataforma o de grupo.",
            )
        if not manager.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No puedes asignar un administrador inactivo.",
            )
        # Group admins may manage only one group; platform admins can manage many.
        if not manager.is_superuser:
            assignment_query = select(WorkGroupManager.group_id).where(
                WorkGroupManager.user_id == manager_id
            )
            if current_group_id is not None:
                assignment_query = assignment_query.where(
                    WorkGroupManager.group_id != current_group_id
                )
            assignment = await session.execute(assignment_query)
            if assignment.scalar_one_or_none() is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"{manager.name} ya tiene un grupo de trabajo asignado. "
                        "Los administradores de grupo solo pueden gestionar uno."
                    ),
                )
        managers.append(manager)
    return managers


async def replace_group_managers(
    session: AsyncSession,
    group_id: uuid.UUID,
    managers: list[User],
    assigned_by_id: uuid.UUID | None,
) -> None:
    await session.execute(
        delete(WorkGroupManager).where(WorkGroupManager.group_id == group_id)
    )
    for manager in managers:
        session.add(
            WorkGroupManager(
                group_id=group_id,
                user_id=manager.id,
                assigned_by_id=assigned_by_id,
            )
        )
