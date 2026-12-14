"""Admin user-management endpoints."""

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi_users import BaseUserManager
from fastapi_users.exceptions import InvalidPasswordException, UserAlreadyExists
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.account import profile_fields
from app.api.routers.admin.invites import (
    add_evaluator_to_group,
    invite_user,
    validate_evaluator_group_assignment,
)
from app.api.routers.admin.permissions import (
    can_access_managed_user,
    can_edit_admin_permissions,
    can_edit_evaluator_profile,
    can_manage_status,
    ensure_can_create_role,
    has_all_admin_permissions,
    managed_evaluator_ids_query,
    resolve_granted_permissions,
)
from app.api.routers.admin.serialization import (
    get_user_or_404,
    serialize_user,
    serialize_users,
)
from app.db import AccessToken, User, get_async_session
from app.schemas.account import ProfileUpdate
from app.schemas.admin import (
    AdminBulkCreateFailure,
    AdminBulkCreateResult,
    AdminBulkCreateUsers,
    AdminCreateUser,
    AdminSetUserStatus,
    AdminUpdatePermissions,
)
from app.schemas.common import ADMIN_PERMISSION_FIELDS
from app.schemas.user import UserRead, UserUpdate
from app.users import current_admin_user, get_user_manager

logger = logging.getLogger("app.admin")

router = APIRouter(prefix="/admin", tags=["admin"])


@router.post(
    "/users",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_user(
    payload: AdminCreateUser,
    actor: User = Depends(current_admin_user),
    user_manager: BaseUserManager = Depends(get_user_manager),
    session: AsyncSession = Depends(get_async_session),
) -> User:
    """Invite an admin/evaluador by email and send temporary credentials."""
    ensure_can_create_role(actor, payload.role)

    group = await validate_evaluator_group_assignment(
        session, actor, payload.role, payload.group_id
    )
    granted = resolve_granted_permissions(actor, payload)

    try:
        user = await invite_user(
            email=str(payload.email),
            role=payload.role,
            granted=granted,
            actor=actor,
            user_manager=user_manager,
        )
        await add_evaluator_to_group(session, user, group, actor)
        return user
    except UserAlreadyExists:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ya existe un usuario con ese correo.",
        )
    except InvalidPasswordException as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=exc.reason,
        )


MAX_BULK_INVITES = 200


@router.post(
    "/users/bulk",
    response_model=AdminBulkCreateResult,
    status_code=status.HTTP_200_OK,
)
async def create_users_bulk(
    payload: AdminBulkCreateUsers,
    actor: User = Depends(current_admin_user),
    user_manager: BaseUserManager = Depends(get_user_manager),
    session: AsyncSession = Depends(get_async_session),
) -> AdminBulkCreateResult:
    """Invite many users; shared admin permissions apply to the whole list."""
    ensure_can_create_role(actor, payload.role)

    group = await validate_evaluator_group_assignment(
        session, actor, payload.role, payload.group_id
    )

    # Deduplicate while preserving order.
    seen: set[str] = set()
    emails: list[str] = []
    for raw in payload.emails:
        email = str(raw).strip().lower()
        if not email or email in seen:
            continue
        seen.add(email)
        emails.append(email)

    if not emails:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debes indicar al menos un correo.",
        )
    if len(emails) > MAX_BULK_INVITES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Máximo {MAX_BULK_INVITES} correos por carga.",
        )

    granted = resolve_granted_permissions(actor, payload)
    created: list[User] = []
    failed: list[AdminBulkCreateFailure] = []

    for email in emails:
        try:
            user = await invite_user(
                email=email,
                role=payload.role,
                granted=granted,
                actor=actor,
                user_manager=user_manager,
            )
            await add_evaluator_to_group(session, user, group, actor)
            created.append(user)
        except UserAlreadyExists:
            failed.append(
                AdminBulkCreateFailure(
                    email=email,
                    error="Ya existe un usuario con ese correo.",
                )
            )
        except InvalidPasswordException as exc:
            failed.append(AdminBulkCreateFailure(email=email, error=str(exc.reason)))
        except Exception as exc:  # noqa: BLE001
            logger.exception("Bulk invite failed for %s", email)
            failed.append(
                AdminBulkCreateFailure(
                    email=email,
                    error=str(exc) or "No se pudo crear el usuario.",
                )
            )

    return AdminBulkCreateResult(created=created, failed=failed)


@router.get(
    "/users/{user_id}",
    response_model=UserRead,
)
async def get_user(
    user_id: uuid.UUID,
    actor: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> UserRead:
    """Fetch a single platform user by id."""
    target = await get_user_or_404(session, user_id)
    if target.id != actor.id and not await can_access_managed_user(
        session, actor, target
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes acceso a este usuario.",
        )
    return await serialize_user(session, target)


@router.get(
    "/users",
    response_model=list[UserRead],
)
async def list_users(
    role: str | None = None,
    for_group_assignment: bool = False,
    actor: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[UserRead]:
    """List platform users, optionally filtered by role.

    Group admins only see evaluators in their managed groups.
    Superadmins may pass for_group_assignment=true to list all active
    evaluators when assigning members to a work group.
    """
    query = select(User).order_by(User.created_at.desc(), User.name)
    if not actor.is_superuser:
        if role == "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Solo un superadmin puede ver administradores.",
            )
        if for_group_assignment:
            if not actor.can_manage_work_groups:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="No tienes permiso para asignar evaluadores a grupos.",
                )
            # Group admins only see evaluators already under their control.
            query = query.where(
                User.role == "evaluador",
                User.is_active.is_(True),
                User.id.in_(managed_evaluator_ids_query(actor.id)),
            )
        else:
            query = query.where(
                User.role == "evaluador",
                User.id.in_(managed_evaluator_ids_query(actor.id)),
            )
    elif role:
        query = query.where(User.role == role)
        if for_group_assignment:
            query = query.where(User.is_active.is_(True))
    result = await session.execute(query)
    return await serialize_users(session, list(result.scalars().all()))


@router.patch(
    "/users/{user_id}/status",
    response_model=UserRead,
)
async def set_user_status(
    user_id: uuid.UUID,
    payload: AdminSetUserStatus,
    actor: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> UserRead:
    """Activate or deactivate a platform user (is_active)."""
    if actor.id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No puedes cambiar tu propio estado.",
        )

    target = await get_user_or_404(session, user_id)

    if not await can_access_managed_user(session, actor, target):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo puedes gestionar evaluadores de tus grupos de trabajo.",
        )

    if not can_manage_status(actor, target.role):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "No tienes permisos para cambiar el estado de administradores."
                if target.role == "admin"
                else "No tienes permisos para cambiar el estado de evaluadores."
            ),
        )

    if target.is_superuser and not actor.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No puedes cambiar el estado de un superadministrador.",
        )

    if target.is_active == payload.is_active:
        return await serialize_user(session, target)

    target.is_active = payload.is_active

    # Revoke sessions when deactivating so the user cannot keep using the app.
    if not payload.is_active:
        await session.execute(
            delete(AccessToken).where(AccessToken.user_id == target.id)
        )

    await session.commit()
    await session.refresh(target)
    return await serialize_user(session, target)


@router.patch(
    "/users/{user_id}/permissions",
    response_model=UserRead,
)
async def update_admin_permissions(
    user_id: uuid.UUID,
    payload: AdminUpdatePermissions,
    actor: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> User:
    """Edit permission flags of another administrator.

    Only a platform superadmin may change this classification.
    """
    if not can_edit_admin_permissions(actor):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permisos para editar permisos de administradores.",
        )

    if actor.id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No puedes editar tus propios permisos.",
        )

    target = await get_user_or_404(session, user_id)

    if target.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Solo se pueden editar permisos de administradores.",
        )

    for key in ADMIN_PERMISSION_FIELDS:
        new_value = getattr(payload, key)
        setattr(target, key, new_value)
    target.is_superuser = has_all_admin_permissions(target)

    await session.commit()
    await session.refresh(target)
    return target


@router.patch(
    "/users/{user_id}/profile",
    response_model=UserRead,
)
async def update_user_profile(
    user_id: uuid.UUID,
    payload: ProfileUpdate,
    actor: User = Depends(current_admin_user),
    user_manager: BaseUserManager = Depends(get_user_manager),
    session: AsyncSession = Depends(get_async_session),
) -> User:
    """Edit an evaluator's profile fields (email never changes)."""
    if not can_edit_evaluator_profile(actor):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permisos para editar perfiles de evaluadores.",
        )

    target = await get_user_or_404(session, user_id)

    if target.role != "evaluador":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Solo se pueden editar perfiles de evaluadores desde aquí.",
        )

    if not await can_access_managed_user(session, actor, target):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo puedes editar evaluadores de tus grupos de trabajo.",
        )

    fields = profile_fields(payload)
    return await user_manager.update(UserUpdate(**fields), target, safe=False)
