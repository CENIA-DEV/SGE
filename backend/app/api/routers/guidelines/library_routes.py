"""`/guidelines`: the library listing and creating a guideline."""

from __future__ import annotations

import uuid

from fastapi import Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.evaluation_processes import load_creator_names
from app.api.routers.guidelines.documents import (
    _assert_draft_exists,
    _draft_gs_url,
    _upload_content,
)
from app.api.routers.guidelines.helpers import (
    _assert_name_available,
    _commit_or_name_conflict,
    _has_system_version,
    _permissions,
    guideline_process_counts,
)
from app.api.routers.guidelines.routers import router
from app.db import EvaluationProcess, Guideline, User, get_async_session
from app.schemas.guideline import GuidelineCreate, GuidelineDetailRead, GuidelineRead
from app.services.access import (
    admin_has_global_process_access,
    resolve_my_access,
    resolve_scoped_creator_ids,
)
from app.users import current_active_user


@router.get("", response_model=list[GuidelineRead])
async def list_guidelines(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[GuidelineRead]:
    query = select(Guideline).order_by(Guideline.name.asc())
    # Resolved once for the whole listing and reused for every row's `can_edit`,
    # instead of one scope join per guideline. A global admin needs no set at
    # all: both the filter below and `can_edit_guideline` short-circuit on the
    # flag.
    scoped_creator_ids = (
        None
        if admin_has_global_process_access(user)
        else await resolve_scoped_creator_ids(session, user)
    )
    if scoped_creator_ids is not None:
        # A scoped admin can edit the guidelines of the creators they manage
        # (see creator_in_admin_scope), so the library must list them too.
        # One set-based filter, deliberately not the per-row helpers.
        query = query.where(
            or_(
                Guideline.created_by_id.in_(scoped_creator_ids),
                Guideline.created_by_id.is_(None),
            )
        )
    result = await session.execute(query)
    guidelines = result.scalars().all()
    counts = await guideline_process_counts(session, [g.id for g in guidelines])
    names = await load_creator_names(
        session, [g.created_by_id for g in guidelines if g.created_by_id is not None]
    )
    rows: list[GuidelineRead] = []
    for g in guidelines:
        process_count = counts.get(g.id, 0)
        can_edit, can_delete = await _permissions(
            session,
            g,
            user,
            process_count=process_count,
            scoped_creator_ids=scoped_creator_ids,
        )
        rows.append(
            GuidelineRead(
                id=g.id,
                url=g.url,
                name=g.name,
                score=g.score,
                used_for_evaluation=g.used_for_evaluation,
                created_by_id=g.created_by_id,
                created_by_name=(
                    names.get(g.created_by_id) if g.created_by_id else None
                ),
                created_at=g.created_at,
                updated_at=g.updated_at,
                evaluation_process_count=process_count,
                can_edit=can_edit,
                can_delete=can_delete,
            )
        )
    return rows


@router.post(
    "", response_model=GuidelineDetailRead, status_code=status.HTTP_201_CREATED
)
async def create_guideline(
    payload: GuidelineCreate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> GuidelineDetailRead:
    process: EvaluationProcess | None = None
    if payload.for_process_id is not None:
        process = await session.get(EvaluationProcess, payload.for_process_id)
        if process is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Proceso de evaluación no encontrado.",
            )
        if await resolve_my_access(session, process, user) is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tienes permiso para gestionar este proceso.",
            )
        if process.cvs_url:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No se puede cambiar la pauta de un proceso ya evaluado.",
            )
    # Always a brand-new row. Reusing `process.guideline_id` overwrote whatever
    # the process happened to have attached — and `apply_update` lets a user
    # attach any library pauta — so regenerating a process's pauta rewrote a
    # shared one (content, name, created_by_id, used_for_evaluation) for every
    # process using it. The previous pauta is left in the library; it now has
    # one fewer process attached, so its owner can delete it if they want.
    guideline_id = uuid.uuid4().hex
    # Rejected, not auto-disambiguated: this name was typed in the editor, so
    # silently saving it as "… (2)" contradicted the 400 that PUT returns for
    # the very same name. `_unique_name` stays for derived names (duplicate()).
    await _assert_name_available(session, payload.name, creator_id=user.id)

    # Derived server-side from an opaque id; never taken from the request.
    draft_gs_url: str | None = None
    if payload.system_draft_id:
        draft_gs_url = _draft_gs_url(payload.system_draft_id)
        # A well-formed id is not proof the object is there: it may have been
        # invented, or discarded by DELETE /drafts/{id} (whose 409 only guards
        # drafts a guideline already references). Persisting it unchecked left
        # the pauta permanently offering an original version that 502s.
        # Checked before uploading anything, so the 400 leaves no orphan.
        await _assert_draft_exists(draft_gs_url)

    # A generated guideline's live document goes straight to the `_user` object
    # `update_guideline` will keep overwriting. Writing it to `<id>.json` first
    # left that object referenced by nothing after the first edit, since
    # `url_system` points at the draft rather than at `<id>.json`.
    live_object_id = f"{guideline_id}_user" if payload.system_draft_id else guideline_id
    gs_url = await _upload_content(live_object_id, payload)
    system_gs_url = draft_gs_url or gs_url

    guideline = Guideline(
        id=guideline_id,
        url=gs_url,
        url_system=system_gs_url,
        url_user=gs_url if payload.system_draft_id else None,
        name=payload.name,
        score=payload.puntaje_maximo,
        created_by_id=user.id,
    )
    session.add(guideline)

    # The process's guideline_id FK requires the new guideline row to exist.
    await session.flush()

    if process is not None:
        process.guideline_id = guideline.id

    await _commit_or_name_conflict(session, orphan_urls=frozenset({gs_url}))
    await session.refresh(guideline)

    return GuidelineDetailRead(
        id=guideline.id,
        url=guideline.url,
        name=guideline.name,
        score=guideline.score,
        used_for_evaluation=guideline.used_for_evaluation,
        created_by_id=guideline.created_by_id,
        created_by_name=user.name,
        created_at=guideline.created_at,
        updated_at=guideline.updated_at,
        evaluation_process_count=1 if process is not None else 0,
        factors=payload.factors,
        has_system_version=_has_system_version(guideline),
        # Just created by this user, so always theirs to edit; deletable only
        # while it is not attached to the process it was created for.
        can_edit=True,
        can_delete=process is None,
    )
