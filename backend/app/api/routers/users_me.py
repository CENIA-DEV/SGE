"""The current user and peer user profiles for authenticated users (read-only)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.admin import get_user_or_404
from app.db import User, WorkGroupMember, get_async_session
from app.schemas.user import UserRead
from app.services.access import admin_manages_evaluator
from app.users import current_active_user

me_router = APIRouter(prefix="/me/users", tags=["users"])
# Only GET /users/me from fastapi-users' users router: the rest of it
# (PATCH /users/me, GET/PATCH/DELETE /users/{id}) went unused, and DELETE left
# the deleted user's pautas owner-less, i.e. shared and never frozen.
current_user_router = APIRouter(prefix="/users", tags=["users"])


@current_user_router.get("/me", response_model=UserRead)
async def get_current_user(user: User = Depends(current_active_user)) -> User:
    return user


@me_router.get("/{user_id}", response_model=UserRead)
async def get_peer_user(
    user_id: uuid.UUID,
    session: AsyncSession = Depends(get_async_session),
    actor: User = Depends(current_active_user),
) -> User:
    """Fetch another platform user's profile (read-only side sheet)."""
    target = await get_user_or_404(session, user_id)
    if target.id == actor.id or actor.is_superuser:
        return target

    if target.role == "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes acceso al perfil de este administrador.",
        )

    if actor.role == "admin":
        if target.created_by_id == actor.id:
            return target
        if await admin_manages_evaluator(session, actor.id, target.id):
            return target
    else:
        actor_groups = select(WorkGroupMember.group_id).where(
            WorkGroupMember.user_id == actor.id
        )
        same_group = await session.execute(
            select(WorkGroupMember.id).where(
                WorkGroupMember.user_id == target.id,
                WorkGroupMember.group_id.in_(actor_groups),
            )
            # The two users can share more than one group.
            .limit(1)
        )
        if same_group.scalar_one_or_none() is not None:
            return target

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="No tienes acceso a este perfil.",
    )
