"""Building `EvaluationProcessRead` responses, alone or for a listing."""

from __future__ import annotations

import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import (
    EvaluationProcess,
    Guideline,
    User,
    WorkGroup,
    WorkGroupMember,
)
from app.schemas.common import ManagedWorkGroupBrief
from app.schemas.evaluation_process import EvaluationProcessRead
from app.schemas.guideline import GuidelineSummary
from app.services.access import (
    admin_has_global_process_access,
    resolve_my_access,
    resolve_scoped_creator_ids,
)


async def get_creator_name(
    session: AsyncSession, created_by_id: uuid.UUID | None
) -> str | None:
    if not created_by_id:
        return None
    result = await session.execute(select(User.name).where(User.id == created_by_id))
    return result.scalar_one_or_none()


async def load_creator_names(
    session: AsyncSession, user_ids: list[uuid.UUID]
) -> dict[uuid.UUID, str]:
    """The batched form of `get_creator_name`, for listings."""
    if not user_ids:
        return {}
    result = await session.execute(
        select(User.id, User.name).where(User.id.in_(set(user_ids)))
    )
    return dict(result.all())


def serialize_process(
    process: EvaluationProcess,
    *,
    created_by_name: str | None,
    my_access: str | None,
    work_groups: list[ManagedWorkGroupBrief] | None = None,
    guideline: Guideline | None = None,
    guideline_created_by_name: str | None = None,
) -> EvaluationProcessRead:
    guideline_read = None
    if guideline is not None:
        guideline_read = GuidelineSummary(
            id=guideline.id,
            url=guideline.url,
            name=guideline.name,
            score=guideline.score,
            used_for_evaluation=guideline.used_for_evaluation,
            created_by_id=guideline.created_by_id,
            created_by_name=guideline_created_by_name,
            created_at=guideline.created_at,
            updated_at=guideline.updated_at,
        )
    return EvaluationProcessRead(
        id=process.id,
        code=process.code,
        name=process.name,
        required_profile=process.required_profile,
        guideline_id=process.guideline_id,
        guideline=guideline_read,
        cvs_url=process.cvs_url,
        applicant_count=process.applicant_count,
        status=process.status,  # type: ignore[arg-type]
        results=process.results,
        evaluation_started_at=process.evaluation_started_at,
        evaluation_error=process.evaluation_error,
        created_at=process.created_at,
        updated_at=process.updated_at,
        created_by_id=process.created_by_id,
        created_by_name=created_by_name,
        is_active=process.is_active,
        my_access=my_access,  # type: ignore[arg-type]
        work_groups=work_groups or [],
    )


async def load_work_groups_by_creator(
    session: AsyncSession, creator_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[ManagedWorkGroupBrief]]:
    if not creator_ids:
        return {}
    result = await session.execute(
        select(WorkGroupMember.user_id, WorkGroup.id, WorkGroup.name)
        .join(WorkGroup, WorkGroup.id == WorkGroupMember.group_id)
        .where(WorkGroupMember.user_id.in_(creator_ids))
        .order_by(WorkGroup.name.asc())
    )
    groups_by_user: dict[uuid.UUID, list[ManagedWorkGroupBrief]] = {
        user_id: [] for user_id in creator_ids
    }
    for user_id, group_id, name in result.all():
        groups_by_user.setdefault(user_id, []).append(
            ManagedWorkGroupBrief(id=group_id, name=name)
        )
    return groups_by_user


@dataclass(frozen=True)
class ProcessListContext:
    """Lookups shared by every row of a process listing.

    `to_read` runs per row, so each row otherwise cost a guideline fetch, two
    creator lookups and — for a scoped admin — a join inside `resolve_my_access`.
    """

    creator_names: dict[uuid.UUID, str]
    guidelines: dict[str, Guideline]
    work_groups: dict[uuid.UUID, list[ManagedWorkGroupBrief]]
    # None without a viewer, and then `to_read` computes no `my_access` anyway.
    scoped_creator_ids: set[uuid.UUID] | None = None


async def load_process_list_context(
    session: AsyncSession,
    processes: list[EvaluationProcess],
    user: User | None = None,
) -> ProcessListContext:
    guideline_ids = list({p.guideline_id for p in processes if p.guideline_id})
    guidelines: dict[str, Guideline] = {}
    if guideline_ids:
        result = await session.execute(
            select(Guideline).where(Guideline.id.in_(guideline_ids))
        )
        guidelines = {g.id: g for g in result.scalars().all()}

    process_creator_ids = [p.created_by_id for p in processes if p.created_by_id]
    creator_ids = process_creator_ids + [
        g.created_by_id for g in guidelines.values() if g.created_by_id
    ]
    return ProcessListContext(
        creator_names=await load_creator_names(session, creator_ids),
        guidelines=guidelines,
        work_groups=await load_work_groups_by_creator(
            session, list(set(process_creator_ids))
        ),
        # A global admin short-circuits on the flag, so resolving the set
        # would be a query per listing for nothing.
        scoped_creator_ids=(
            await resolve_scoped_creator_ids(session, user)
            if user is not None and not admin_has_global_process_access(user)
            else None
        ),
    )


async def to_read(
    session: AsyncSession,
    process: EvaluationProcess,
    user: User | None = None,
    *,
    work_groups: list[ManagedWorkGroupBrief] | None = None,
    context: ProcessListContext | None = None,
) -> EvaluationProcessRead:
    my_access = None
    if user is not None:
        my_access = await resolve_my_access(
            session,
            process,
            user,
            scoped_creator_ids=context.scoped_creator_ids if context else None,
        )

    async def creator_name(created_by_id: uuid.UUID | None) -> str | None:
        if context is None:
            return await get_creator_name(session, created_by_id)
        return context.creator_names.get(created_by_id) if created_by_id else None

    groups = work_groups
    if groups is None and process.created_by_id is not None:
        if context is not None:
            groups = context.work_groups.get(process.created_by_id, [])
        else:
            groups_map = await load_work_groups_by_creator(
                session, [process.created_by_id]
            )
            groups = groups_map.get(process.created_by_id, [])

    guideline = None
    guideline_created_by_name = None
    if process.guideline_id:
        if context is not None:
            guideline = context.guidelines.get(process.guideline_id)
        else:
            guideline = await session.get(Guideline, process.guideline_id)
        if guideline is not None:
            guideline_created_by_name = await creator_name(guideline.created_by_id)

    return serialize_process(
        process,
        created_by_name=await creator_name(process.created_by_id),
        my_access=my_access,
        work_groups=groups,
        guideline=guideline,
        guideline_created_by_name=guideline_created_by_name,
    )
