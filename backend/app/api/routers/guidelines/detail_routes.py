"""`/guidelines/{guideline_id}` and its sub-resources."""

from __future__ import annotations

import asyncio
import logging
import uuid

from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.evaluation_processes import (
    get_creator_name,
    load_process_list_context,
    to_read,
)
from app.api.routers.guidelines.documents import (
    _download_content,
    _upload_content,
    _write_guideline_content,
)
from app.api.routers.guidelines.helpers import (
    _assert_can_edit,
    _assert_can_view,
    _assert_name_available,
    _commit_or_name_conflict,
    _get_guideline_or_404,
    _has_system_version,
    _permissions,
    _unique_name,
    _urls_referenced_elsewhere,
    guideline_process_counts,
)
from app.api.routers.guidelines.routers import router
from app.db import EvaluationProcess, Guideline, User, get_async_session
from app.schemas.evaluation_process import EvaluationProcessRead
from app.schemas.guideline import (
    GuidelineDetailRead,
    GuidelineDuplicate,
    GuidelineUpdate,
)
from app.services.access import (
    admin_has_global_process_access,
    resolve_my_access,
    resolve_scoped_creator_ids,
)
from app.services.gcs import GcsError, delete_guideline_json
from app.users import current_active_user

logger = logging.getLogger("app.guidelines")


@router.get("/{guideline_id}", response_model=GuidelineDetailRead)
async def get_guideline(
    guideline_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> GuidelineDetailRead:
    guideline = await _get_guideline_or_404(session, guideline_id)
    await _assert_can_view(session, guideline, user)
    content = await _download_content(guideline.url)
    counts = await guideline_process_counts(session, [guideline_id])
    process_count = counts.get(guideline_id, 0)
    can_edit, can_delete = await _permissions(
        session, guideline, user, process_count=process_count
    )
    return GuidelineDetailRead(
        id=guideline.id,
        url=guideline.url,
        name=guideline.name,
        # From the document, not the SQL column: a guideline stored under the
        # old sum-equals-max rule loads with derived maxima, and the two would
        # otherwise disagree in the same response.
        score=content.puntaje_maximo,
        used_for_evaluation=guideline.used_for_evaluation,
        created_by_id=guideline.created_by_id,
        created_by_name=await get_creator_name(session, guideline.created_by_id),
        created_at=guideline.created_at,
        updated_at=guideline.updated_at,
        evaluation_process_count=process_count,
        factors=content.factors,
        has_system_version=_has_system_version(guideline),
        can_edit=can_edit,
        can_delete=can_delete,
    )


@router.get("/{guideline_id}/system-version", response_model=GuidelineDetailRead)
async def get_guideline_system_version(
    guideline_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> GuidelineDetailRead:
    """The frozen, originally system-generated draft, before any edits."""
    guideline = await _get_guideline_or_404(session, guideline_id)
    # Before the has-a-system-version check, so a 404 never distinguishes
    # "no such version" from "not yours to look at".
    await _assert_can_view(session, guideline, user)
    if not _has_system_version(guideline):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Esta pauta no tiene una versión original del sistema distinta.",
        )
    system_url = guideline.url_system
    content = await _download_content(system_url)
    counts = await guideline_process_counts(session, [guideline_id])
    process_count = counts.get(guideline_id, 0)
    can_edit, can_delete = await _permissions(
        session, guideline, user, process_count=process_count
    )
    return GuidelineDetailRead(
        id=guideline.id,
        url=system_url,
        name=content.name,
        score=content.puntaje_maximo,
        used_for_evaluation=guideline.used_for_evaluation,
        created_by_id=guideline.created_by_id,
        created_by_name=await get_creator_name(session, guideline.created_by_id),
        created_at=guideline.created_at,
        updated_at=guideline.updated_at,
        evaluation_process_count=process_count,
        factors=content.factors,
        has_system_version=False,
        can_edit=can_edit,
        can_delete=can_delete,
    )


@router.post("/{guideline_id}/duplicate", response_model=GuidelineDetailRead)
async def duplicate_guideline(
    guideline_id: str,
    payload: GuidelineDuplicate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> GuidelineDetailRead:
    """Copy a guideline's content into a brand-new guideline.

    Used when a process wants to base its own pauta on one originating from
    another process/library entry without mutating the shared original —
    editing the copy afterwards never mirrors back to other processes.
    """
    source = await _get_guideline_or_404(session, guideline_id)
    # View, not edit: basing your own pauta on one you may read is the point.
    # Checked before the download so the content of an inaccessible pauta is
    # never fetched, let alone returned.
    await _assert_can_view(session, source, user)
    content = await _download_content(source.url)
    base_name = payload.name or f"{source.name} (copia)"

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

    # Always a brand-new row, never the process's current guideline_id slot.
    # Reusing it overwrote the very pauta being copied whenever the process was
    # already pointing at the source (which is what the "Hacer copia" button in
    # the process detail does), losing the original's history and owner.
    new_id = uuid.uuid4().hex
    # Both the "(copia)" default and the caller-supplied name are derived from a
    # process or source name, never typed by a person, so disambiguate rather
    # than reject — copying twice must not 400.
    content.name = await _unique_name(session, base_name, creator_id=user.id)

    # Straight to the `_user` object the first edit overwrites (as for a
    # generated guideline): `<new_id>.json` would be orphaned by that edit.
    gs_url = await _upload_content(f"{new_id}_user", content)

    # The copy inherits the source's system version rather than treating its own
    # first save as the original, so copying a generated pauta keeps "Ver pauta
    # original del sistema" instead of silently losing it. Two rows then point at
    # the same object; `_urls_referenced_elsewhere` already keeps either one's
    # deletion from removing a document the other still uses.
    guideline = Guideline(
        id=new_id,
        url=gs_url,
        url_system=source.url_system,
        url_user=gs_url,
        name=content.name,
        score=content.puntaje_maximo,
        created_by_id=user.id,
    )
    session.add(guideline)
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
        factors=content.factors,
        has_system_version=_has_system_version(guideline),
        can_edit=True,
        can_delete=process is None,
    )


@router.put("/{guideline_id}", response_model=GuidelineDetailRead)
async def update_guideline(
    guideline_id: str,
    payload: GuidelineUpdate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> GuidelineDetailRead:
    guideline = await _get_guideline_or_404(session, guideline_id)
    await _assert_can_edit(session, guideline, user)
    if guideline.used_for_evaluation:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Esta pauta ya se usó para evaluar un proceso. "
                "No es posible editarla."
            ),
        )
    # The owner's namespace, not the editor's: an admin editing someone else's
    # pauta must be checked against the rows that share its unique index.
    await _assert_name_available(
        session,
        payload.name,
        creator_id=guideline.created_by_id,
        exclude_id=guideline_id,
    )

    gs_url = await _write_guideline_content(guideline, payload)
    await _commit_or_name_conflict(session, orphan_urls=frozenset({gs_url}))

    counts = await guideline_process_counts(session, [guideline_id])
    process_count = counts.get(guideline_id, 0)
    return GuidelineDetailRead(
        id=guideline.id,
        url=guideline.url,
        name=guideline.name,
        score=guideline.score,
        used_for_evaluation=guideline.used_for_evaluation,
        created_by_id=guideline.created_by_id,
        created_by_name=await get_creator_name(session, guideline.created_by_id),
        created_at=guideline.created_at,
        updated_at=guideline.updated_at,
        evaluation_process_count=process_count,
        factors=payload.factors,
        has_system_version=_has_system_version(guideline),
        # _assert_can_edit passed to get here.
        can_edit=True,
        can_delete=process_count == 0,
    )


# There is no POST /{id}/revert-to-system: it mutated any user's guideline with
# no permission check and had no consumer. The editor reverts in client state
# (GET .../system-version, then the usual PUT), which goes through
# update_guideline's _assert_can_edit and used_for_evaluation guards.


@router.delete("/{guideline_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_guideline(
    guideline_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    guideline = await _get_guideline_or_404(session, guideline_id)
    await _assert_can_edit(
        session,
        guideline,
        user,
        detail="No tienes permiso para eliminar esta pauta.",
    )

    counts = await guideline_process_counts(session, [guideline_id])
    if counts.get(guideline_id, 0) > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "No se puede eliminar: la pauta está asociada a uno o más "
                "procesos de evaluación."
            ),
        )

    urls_to_delete = {
        url
        for url in (guideline.url, guideline.url_system, guideline.url_user)
        if url is not None
    }
    # Two guidelines generated from the same draft share a `url_system` object,
    # so deleting one must not break the other's system-version view.
    urls_to_delete -= await _urls_referenced_elsewhere(
        session, urls_to_delete, exclude_id=guideline_id
    )
    await session.delete(guideline)
    await session.commit()

    for gs_url in urls_to_delete:
        try:
            await asyncio.to_thread(delete_guideline_json, gs_url)
        except (ValueError, GcsError):
            # GcsError, not just GcsDeleteError: the row is already committed
            # at this point, so an unconfigured bucket would turn a successful
            # 204 into a 500 after the delete.
            logger.exception("Orphan guideline document left at %s", gs_url)


@router.get("/{guideline_id}/processes", response_model=list[EvaluationProcessRead])
async def list_guideline_processes(
    guideline_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[EvaluationProcessRead]:
    guideline = await _get_guideline_or_404(session, guideline_id)
    await _assert_can_view(session, guideline, user)

    query = (
        select(EvaluationProcess)
        .where(EvaluationProcess.guideline_id == guideline_id)
        .order_by(EvaluationProcess.created_at.desc())
    )
    if not admin_has_global_process_access(user):
        # Same set `has_accessible_process` scopes with: the creators this user
        # may act for, which for a non-admin is just themself.
        creator_ids = await resolve_scoped_creator_ids(session, user)
        query = query.where(EvaluationProcess.created_by_id.in_(creator_ids))

    result = await session.execute(query)
    processes = list(result.scalars().all())
    context = await load_process_list_context(session, processes, user)
    return [await to_read(session, p, user, context=context) for p in processes]
