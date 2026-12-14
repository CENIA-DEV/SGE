"""Shared access rules for processes and guidelines.

These used to live in `api/routers/evaluation_processes.py` (the process ones)
and `api/routers/guidelines.py` (the guideline ones). Since `guidelines.py`
imports from `evaluation_processes.py`, the guideline checks were unreachable
from the process router, which is how `apply_update` came to attach any
guideline id without a permission check. Keeping both sets here — a module that
imports no router — makes them usable from either side without a cycle.

Every check takes an optional `scoped_creator_ids`: the set of creators a
limited admin may act for. Resolving it costs a join, and a single request can
need it several times (once per guideline check, once per row of a listing), so
callers that already have it pass it down. See `resolve_scoped_creator_ids`.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import (
    EvaluationProcess,
    Guideline,
    User,
    WorkGroupManager,
    WorkGroupMember,
)


def admin_has_global_process_access(user: User) -> bool:
    return bool(user.is_superuser or user.can_view_all_processes)


async def admin_scoped_creator_ids(
    session: AsyncSession, admin: User
) -> set[uuid.UUID]:
    """User IDs whose processes a limited admin may manage.

    Includes the admin themself plus evaluators who belong to any work group
    assigned to this admin (active or inactive groups still count).
    """
    result = await session.execute(
        select(WorkGroupMember.user_id)
        .join(
            WorkGroupManager,
            WorkGroupManager.group_id == WorkGroupMember.group_id,
        )
        .where(WorkGroupManager.user_id == admin.id)
    )
    ids = set(result.scalars().all())
    ids.add(admin.id)
    return ids


async def resolve_scoped_creator_ids(
    session: AsyncSession,
    user: User,
    cached: set[uuid.UUID] | None = None,
) -> set[uuid.UUID]:
    """The creators `user` may act for, reusing `cached` when given.

    For a non-admin that is just themself, so the same set answers both "whose
    processes can I manage" and "whose processes count as mine" — which is why
    one memoized value serves every check in this module.
    """
    if cached is not None:
        return cached
    if user.role != "admin":
        return {user.id}
    return await admin_scoped_creator_ids(session, user)


async def admin_can_access_process(
    session: AsyncSession,
    admin: User,
    process: EvaluationProcess,
    *,
    scoped_creator_ids: set[uuid.UUID] | None = None,
) -> bool:
    if admin_has_global_process_access(admin):
        return True
    if process.created_by_id is None:
        return False
    if process.created_by_id == admin.id:
        return True
    scoped = await resolve_scoped_creator_ids(session, admin, scoped_creator_ids)
    return process.created_by_id in scoped


async def resolve_my_access(
    session: AsyncSession,
    process: EvaluationProcess,
    user: User,
    *,
    scoped_creator_ids: set[uuid.UUID] | None = None,
) -> str | None:
    if process.created_by_id == user.id:
        return "owner"
    if user.role == "admin" and await admin_can_access_process(
        session, user, process, scoped_creator_ids=scoped_creator_ids
    ):
        return "admin"
    return None


async def creator_in_admin_scope(
    session: AsyncSession,
    guideline: Guideline,
    user: User,
    *,
    scoped_creator_ids: set[uuid.UUID] | None = None,
) -> bool:
    """Whether `user` is an admin managing a work group the guideline's creator
    belongs to.

    The direct analogue of `admin_can_access_process` applied to the
    guideline's creator: an admin without `can_view_all_processes` already gets
    full control of that creator's processes via `require_manage_access`, so
    denying them the process's pauta made the UI offer buttons that 403.
    """
    if user.role != "admin" or guideline.created_by_id is None:
        return False
    scoped = await resolve_scoped_creator_ids(session, user, scoped_creator_ids)
    return guideline.created_by_id in scoped


async def has_accessible_process(
    session: AsyncSession,
    guideline_id: str,
    user: User,
    *,
    scoped_creator_ids: set[uuid.UUID] | None = None,
) -> bool:
    """Whether any process using this guideline is one `user` can access.

    Mirrors the scoping already applied in `list_guideline_processes`.
    """
    creator_ids = await resolve_scoped_creator_ids(session, user, scoped_creator_ids)
    result = await session.execute(
        select(EvaluationProcess.id)
        .where(
            EvaluationProcess.guideline_id == guideline_id,
            EvaluationProcess.created_by_id.in_(creator_ids),
        )
        .limit(1)
    )
    return result.scalar_one_or_none() is not None


async def can_edit_guideline(
    session: AsyncSession,
    guideline: Guideline,
    user: User,
    *,
    scoped_creator_ids: set[uuid.UUID] | None = None,
) -> bool:
    # Deliberately NOT derived from process access: letting anyone who can
    # manage *a* process using this pauta edit it would let an evaluator mutate
    # a shared library pauta behind other people's processes.
    #
    # `admin_has_global_process_access` is a read flag (`can_view_all_processes`)
    # being used as a write grant. That is wrong, but it is wrong system-wide —
    # `admin_can_access_process` above already routes it into
    # `require_manage_access` — so it stays consistent here and is tracked as a
    # separate `can_manage_all_processes` split.
    return (
        admin_has_global_process_access(user)
        or guideline.created_by_id == user.id
        or await creator_in_admin_scope(
            session, guideline, user, scoped_creator_ids=scoped_creator_ids
        )
    )


async def can_view_guideline(
    session: AsyncSession,
    guideline: Guideline,
    user: User,
    *,
    scoped_creator_ids: set[uuid.UUID] | None = None,
) -> bool:
    return (
        await can_edit_guideline(
            session, guideline, user, scoped_creator_ids=scoped_creator_ids
        )
        # System guidelines (no owner) are the shared library.
        or guideline.created_by_id is None
        or await has_accessible_process(
            session, guideline.id, user, scoped_creator_ids=scoped_creator_ids
        )
    )


async def admin_manages_evaluator(
    session: AsyncSession, admin_id: uuid.UUID, evaluator_id: uuid.UUID
) -> bool:
    """Whether the evaluator belongs to some work group this admin manages."""
    result = await session.execute(
        select(WorkGroupMember.id)
        .join(
            WorkGroupManager,
            WorkGroupManager.group_id == WorkGroupMember.group_id,
        )
        .where(
            WorkGroupManager.user_id == admin_id,
            WorkGroupMember.user_id == evaluator_id,
        )
        # An evaluator can share several groups with the same admin.
        .limit(1)
    )
    return result.scalar_one_or_none() is not None
