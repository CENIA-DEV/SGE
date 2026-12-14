"""Work group endpoints scoped to the current user's memberships."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.work_groups.access import ensure_membership
from app.api.routers.work_groups.groups import (
    get_group_or_404,
    load_managers,
    load_members,
    member_count_map,
    serialize_group,
)
from app.db import User, WorkGroup, WorkGroupMember, get_async_session
from app.schemas.work_group import WorkGroupDetail, WorkGroupRead
from app.users import current_active_user

me_router = APIRouter(prefix="/me/work-groups", tags=["work-groups"])


@me_router.get("", response_model=list[WorkGroupRead])
async def list_my_work_groups(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[WorkGroupRead]:
    result = await session.execute(
        select(WorkGroup)
        .join(WorkGroupMember, WorkGroupMember.group_id == WorkGroup.id)
        .where(WorkGroupMember.user_id == user.id)
        .order_by(WorkGroup.name.asc())
    )
    groups = list(result.scalars().all())
    counts = await member_count_map(session, [g.id for g in groups])
    managers = await load_managers(session, [g.id for g in groups])
    return [
        await serialize_group(session, g, counts.get(g.id, 0), managers.get(g.id, []))
        for g in groups
    ]


@me_router.get("/{group_id}", response_model=WorkGroupDetail)
async def get_my_work_group(
    group_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> WorkGroupDetail:
    await ensure_membership(session, group_id, user.id)
    group = await get_group_or_404(session, group_id)
    members = await load_members(session, group.id)
    base = await serialize_group(session, group, len(members))
    return WorkGroupDetail(**base.model_dump(), members=members)
