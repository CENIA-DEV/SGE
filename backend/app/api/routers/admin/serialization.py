"""User loading and serialization for the admin endpoints."""

import uuid

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import User, WorkGroup, WorkGroupManager, WorkGroupMember
from app.schemas.common import ManagedWorkGroupBrief
from app.schemas.user import UserRead


async def get_user_or_404(session: AsyncSession, user_id: uuid.UUID) -> User:
    target = await session.get(User, user_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuario no encontrado.",
        )
    return target


async def load_groups_by_user(
    session: AsyncSession,
    link: type[WorkGroupManager] | type[WorkGroupMember],
    user_ids: list[uuid.UUID],
) -> dict[uuid.UUID, list[ManagedWorkGroupBrief]]:
    """Work groups each user is linked to through `link` (managers or members)."""
    if not user_ids:
        return {}
    result = await session.execute(
        select(link.user_id, WorkGroup.id, WorkGroup.name)
        .join(WorkGroup, WorkGroup.id == link.group_id)
        .where(link.user_id.in_(user_ids))
        .order_by(WorkGroup.name.asc())
    )
    groups_by_user: dict[uuid.UUID, list[ManagedWorkGroupBrief]] = {
        user_id: [] for user_id in user_ids
    }
    for user_id, group_id, name in result.all():
        groups_by_user[user_id].append(ManagedWorkGroupBrief(id=group_id, name=name))
    return groups_by_user


async def serialize_users(session: AsyncSession, users: list[User]) -> list[UserRead]:
    admin_ids = [user.id for user in users if user.role == "admin"]
    evaluator_ids = [user.id for user in users if user.role == "evaluador"]
    managed_by_user = await load_groups_by_user(session, WorkGroupManager, admin_ids)
    member_by_user = await load_groups_by_user(session, WorkGroupMember, evaluator_ids)
    return [
        UserRead.model_validate(user).model_copy(
            update={
                "managed_groups": managed_by_user.get(user.id, []),
                "member_groups": member_by_user.get(user.id, []),
            }
        )
        for user in users
    ]


async def serialize_user(session: AsyncSession, user: User) -> UserRead:
    rows = await serialize_users(session, [user])
    return rows[0]
