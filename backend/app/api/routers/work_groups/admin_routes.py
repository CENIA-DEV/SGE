"""Work group admin endpoints (CRUD and membership management)."""

from __future__ import annotations

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi_users import BaseUserManager
from fastapi_users.exceptions import InvalidPasswordException, UserAlreadyExists
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.admin import invite_user
from app.api.routers.work_groups.access import (
    can_view_group_member_processes,
    can_view_work_groups,
    require_group_access,
    require_group_manage,
)
from app.api.routers.work_groups.groups import (
    get_group_or_404,
    load_managers,
    load_members,
    member_count_map,
    normalize_description,
    normalize_name,
    replace_group_managers,
    serialize_group,
    validate_group_managers,
)
from app.db import User, WorkGroup, WorkGroupManager, WorkGroupMember, get_async_session
from app.schemas.common import ADMIN_PERMISSION_FIELDS
from app.schemas.evaluation_process import EvaluationProcessRead
from app.schemas.work_group import (
    WorkGroupAddMembers,
    WorkGroupAddMembersFailure,
    WorkGroupAddMembersResult,
    WorkGroupCreate,
    WorkGroupDetail,
    WorkGroupMemberRead,
    WorkGroupRead,
    WorkGroupUpdate,
)
from app.services.email import send_work_group_added_email
from app.users import current_admin_user, get_user_manager

logger = logging.getLogger("app.work_groups")

admin_router = APIRouter(prefix="/admin/work-groups", tags=["work-groups"])


# —— Admin endpoints ——


@admin_router.get("", response_model=list[WorkGroupRead])
async def list_work_groups(
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[WorkGroupRead]:
    query = select(WorkGroup).order_by(WorkGroup.created_at.desc())
    if not (admin.is_superuser or admin.can_view_all_work_groups):
        managed_group_ids = select(WorkGroupManager.group_id).where(
            WorkGroupManager.user_id == admin.id
        )
        query = query.where(WorkGroup.id.in_(managed_group_ids))
    result = await session.execute(query)
    groups = list(result.scalars().all())
    group_ids = [g.id for g in groups]
    counts = await member_count_map(session, group_ids)
    managers = await load_managers(session, group_ids)
    return [
        await serialize_group(
            session,
            g,
            counts.get(g.id, 0),
            managers.get(g.id, []),
        )
        for g in groups
    ]


@admin_router.post(
    "", response_model=WorkGroupDetail, status_code=status.HTTP_201_CREATED
)
async def create_work_group(
    payload: WorkGroupCreate,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> WorkGroupDetail:
    if not admin.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo un superadmin puede crear y asignar grupos.",
        )
    managers = await validate_group_managers(session, payload.managed_by_ids)
    group = WorkGroup(
        name=normalize_name(payload.name),
        description=normalize_description(payload.description),
        created_by_id=admin.id,
        is_active=True,
    )
    session.add(group)
    await session.flush()
    await replace_group_managers(session, group.id, managers, admin.id)
    await session.commit()
    await session.refresh(group)
    base = await serialize_group(session, group, 0)
    return WorkGroupDetail(**base.model_dump(), members=[])


@admin_router.get("/{group_id}", response_model=WorkGroupDetail)
async def get_work_group(
    group_id: uuid.UUID,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> WorkGroupDetail:
    group = await get_group_or_404(session, group_id)
    await require_group_access(session, admin, group)
    members = await load_members(session, group.id)
    base = await serialize_group(session, group, len(members))
    return WorkGroupDetail(**base.model_dump(), members=members)


@admin_router.patch("/{group_id}", response_model=WorkGroupDetail)
async def update_work_group(
    group_id: uuid.UUID,
    payload: WorkGroupUpdate,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> WorkGroupDetail:
    group = await get_group_or_404(session, group_id)
    await require_group_manage(session, admin, group)

    if payload.name is not None:
        group.name = normalize_name(payload.name)
    if payload.description is not None:
        group.description = normalize_description(payload.description)
    if payload.is_active is not None:
        group.is_active = payload.is_active
    if payload.managed_by_ids is not None:
        if not admin.is_superuser:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Solo un superadmin puede reasignar el grupo.",
            )
        managers = await validate_group_managers(
            session,
            payload.managed_by_ids,
            current_group_id=group.id,
        )
        await replace_group_managers(session, group.id, managers, admin.id)

    await session.commit()
    await session.refresh(group)
    members = await load_members(session, group.id)
    base = await serialize_group(session, group, len(members))
    return WorkGroupDetail(**base.model_dump(), members=members)


@admin_router.post("/{group_id}/members", response_model=WorkGroupAddMembersResult)
async def add_work_group_members(
    group_id: uuid.UUID,
    payload: WorkGroupAddMembers,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
    user_manager: BaseUserManager = Depends(get_user_manager),
) -> WorkGroupAddMembersResult:
    group = await get_group_or_404(session, group_id)
    await require_group_manage(session, admin, group)
    if not group.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No puedes agregar integrantes a un grupo inactivo.",
        )

    can_invite_new = bool(admin.is_superuser or admin.can_create_evaluators)
    added: list[WorkGroupMemberRead] = []
    failed: list[WorkGroupAddMembersFailure] = []
    seen: set[str] = set()

    for raw_email in payload.emails:
        email = str(raw_email).strip().lower()
        if not email or email in seen:
            continue
        seen.add(email)

        result = await session.execute(select(User).where(User.email == email))
        user = result.scalar_one_or_none()
        if user is None:
            if not can_invite_new:
                failed.append(
                    WorkGroupAddMembersFailure(
                        email=email,
                        error=(
                            "No existe un evaluador con este correo. "
                            "Solo puedes agregar evaluadores ya registrados."
                        ),
                    )
                )
                continue
            try:
                user = await invite_user(
                    email=email,
                    role="evaluador",
                    granted={key: False for key in ADMIN_PERMISSION_FIELDS},
                    actor=admin,
                    user_manager=user_manager,
                )
            except UserAlreadyExists:
                failed.append(
                    WorkGroupAddMembersFailure(
                        email=email,
                        error="Ya existe un usuario con ese correo.",
                    )
                )
                continue
            except InvalidPasswordException as exc:
                failed.append(
                    WorkGroupAddMembersFailure(email=email, error=str(exc.reason))
                )
                continue
            except Exception as exc:  # noqa: BLE001
                logger.exception("Failed to invite evaluator %s into group", email)
                failed.append(
                    WorkGroupAddMembersFailure(
                        email=email,
                        error=str(exc) or "No se pudo crear el evaluador.",
                    )
                )
                continue
        if user.role != "evaluador":
            failed.append(
                WorkGroupAddMembersFailure(
                    email=email,
                    error="Solo se pueden agregar evaluadores al grupo.",
                )
            )
            continue
        if not user.is_active:
            failed.append(
                WorkGroupAddMembersFailure(
                    email=email,
                    error="El evaluador está inactivo.",
                )
            )
            continue

        existing = await session.execute(
            select(WorkGroupMember).where(
                WorkGroupMember.group_id == group.id,
                WorkGroupMember.user_id == user.id,
            )
        )
        if existing.scalar_one_or_none() is not None:
            failed.append(
                WorkGroupAddMembersFailure(
                    email=email,
                    error="Ya pertenece a este grupo.",
                )
            )
            continue

        membership = WorkGroupMember(
            group_id=group.id,
            user_id=user.id,
            added_by_id=admin.id,
        )
        session.add(membership)
        await session.flush()
        member_read = WorkGroupMemberRead(
            id=membership.id,
            user_id=user.id,
            email=user.email,
            name=user.name,
            added_at=membership.added_at,
            added_by_id=admin.id,
            added_by_name=admin.name,
        )
        added.append(member_read)
        try:
            await send_work_group_added_email(
                to=user.email,
                name=user.name,
                group_name=group.name,
                added_by_name=admin.name,
                group_id=str(group.id),
            )
        except Exception:  # noqa: BLE001
            logger.exception("Failed to send work-group email to %s", user.email)

    await session.commit()
    return WorkGroupAddMembersResult(added=added, failed=failed)


@admin_router.delete(
    "/{group_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def remove_work_group_member(
    group_id: uuid.UUID,
    user_id: uuid.UUID,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    group = await get_group_or_404(session, group_id)
    await require_group_manage(session, admin, group)
    result = await session.execute(
        select(WorkGroupMember).where(
            WorkGroupMember.group_id == group_id,
            WorkGroupMember.user_id == user_id,
        )
    )
    membership = result.scalar_one_or_none()
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="El integrante no pertenece a este grupo.",
        )
    await session.delete(membership)
    await session.commit()


@admin_router.get(
    "/{group_id}/member-processes",
    response_model=list[EvaluationProcessRead],
)
async def admin_list_member_processes(
    group_id: uuid.UUID,
    user: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[EvaluationProcessRead]:
    """Processes created by current members of this work group."""
    from app.api.routers import evaluation_processes as ep

    group = await get_group_or_404(session, group_id)
    if not (
        can_view_work_groups(user)
        or await can_view_group_member_processes(session, user, group)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permiso para ver este grupo de trabajo.",
        )
    if not await can_view_group_member_processes(session, user, group):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo puedes ver los procesos de grupos que administras.",
        )
    return await ep.list_member_processes_for_group(
        session, group_id=group_id, viewer=user
    )
