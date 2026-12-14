"""`/admin/evaluation-processes`: processes in an admin's scope."""

from __future__ import annotations

import uuid

from fastapi import Depends, File, Form, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.evaluation_processes.evaluation import (
    evaluate_process_with_file,
)
from app.api.routers.evaluation_processes.lifecycle import (
    apply_update,
    create_process_for_user,
    get_process_or_404,
    refresh_guideline_evaluation_flag,
    require_manage_access,
)
from app.api.routers.evaluation_processes.results import (
    read_applicant_explanation,
    read_applicant_profile,
    read_guideline_scores,
    read_process_results,
)
from app.api.routers.evaluation_processes.routers import admin_router
from app.api.routers.evaluation_processes.serialization import (
    load_process_list_context,
    to_read,
)
from app.api.routers.evaluation_processes.storage import (
    backfill_applicant_count,
    discard_process_applications,
    download_process_applications,
)
from app.db import EvaluationProcess, User, WorkGroupMember, get_async_session
from app.schemas.evaluation_process import (
    ApplicantExplanation,
    ApplicantProfile,
    EvaluationProcessCreate,
    EvaluationProcessRead,
    EvaluationProcessUpdate,
    EvaluationResults,
    GuidelineScores,
)
from app.services.access import (
    admin_has_global_process_access,
    admin_scoped_creator_ids,
)
from app.users import current_admin_user

# —— Admin endpoints (scoped) ——


@admin_router.get("", response_model=list[EvaluationProcessRead])
async def admin_list_processes(
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[EvaluationProcessRead]:
    query = select(EvaluationProcess).order_by(EvaluationProcess.created_at.desc())
    if not admin_has_global_process_access(admin):
        scoped_ids = await admin_scoped_creator_ids(session, admin)
        query = query.where(EvaluationProcess.created_by_id.in_(scoped_ids))
    result = await session.execute(query)
    processes = list(result.scalars().all())
    context = await load_process_list_context(session, processes, admin)
    return [
        await to_read(session, process, admin, context=context) for process in processes
    ]


@admin_router.post(
    "",
    response_model=EvaluationProcessRead,
    status_code=status.HTTP_201_CREATED,
)
async def admin_create_process(
    payload: EvaluationProcessCreate,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationProcessRead:
    process = await create_process_for_user(session, admin, payload)
    return await to_read(session, process, admin)


@admin_router.get("/{process_id}", response_model=EvaluationProcessRead)
async def admin_get_process(
    process_id: uuid.UUID,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationProcessRead:
    process = await get_process_or_404(session, process_id)
    await require_manage_access(session, process, admin)
    await backfill_applicant_count(session, process)
    return await to_read(session, process, admin)


@admin_router.patch("/{process_id}", response_model=EvaluationProcessRead)
async def admin_update_process(
    process_id: uuid.UUID,
    payload: EvaluationProcessUpdate,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationProcessRead:
    process = await get_process_or_404(session, process_id)
    await require_manage_access(session, process, admin)
    await apply_update(session, process, payload, admin)
    await session.commit()
    await session.refresh(process)
    return await to_read(session, process, admin)


@admin_router.post("/{process_id}/evaluate", response_model=EvaluationProcessRead)
async def admin_evaluate_process(
    process_id: uuid.UUID,
    # Optional: omitted to re-run with the spreadsheet already in GCS.
    file: UploadFile | None = File(default=None),
    # Counted in the browser from the same file, so both figures agree.
    applicant_count: int | None = Form(default=None, ge=0),
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationProcessRead:
    process = await get_process_or_404(session, process_id)
    await require_manage_access(session, process, admin)
    process = await evaluate_process_with_file(
        session, process, file, admin, applicant_count
    )
    return await to_read(session, process, admin)


@admin_router.get("/{process_id}/applications/download")
async def admin_download_process_applications(
    process_id: uuid.UUID,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> Response:
    process = await get_process_or_404(session, process_id)
    await require_manage_access(session, process, admin)
    return await download_process_applications(process=process)


@admin_router.get("/{process_id}/guideline-scores", response_model=GuidelineScores)
async def admin_read_guideline_scores(
    process_id: uuid.UUID,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> GuidelineScores:
    process = await get_process_or_404(session, process_id)
    await require_manage_access(session, process, admin)
    return await read_guideline_scores(process)


@admin_router.get("/{process_id}/applicants/{cv_id}", response_model=ApplicantProfile)
async def admin_read_applicant_profile(
    process_id: uuid.UUID,
    cv_id: int,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> ApplicantProfile:
    process = await get_process_or_404(session, process_id)
    await require_manage_access(session, process, admin)
    return await read_applicant_profile(process, cv_id)


@admin_router.get("/{process_id}/results", response_model=EvaluationResults)
async def admin_read_process_results(
    process_id: uuid.UUID,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationResults:
    process = await get_process_or_404(session, process_id)
    await require_manage_access(session, process, admin)
    return await read_process_results(process)


@admin_router.get(
    "/{process_id}/results/{cv_id}/explanation",
    response_model=ApplicantExplanation,
)
async def admin_read_applicant_explanation(
    process_id: uuid.UUID,
    cv_id: int,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> ApplicantExplanation:
    process = await get_process_or_404(session, process_id)
    await require_manage_access(session, process, admin)
    return await read_applicant_explanation(process, cv_id)


@admin_router.delete(
    "/{process_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def admin_delete_process(
    process_id: uuid.UUID,
    admin: User = Depends(current_admin_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    # Locked so the stored file and status read here are the ones deleted,
    # not a snapshot a concurrent /evaluate claim is about to change.
    process = await get_process_or_404(session, process_id, for_update=True)
    await require_manage_access(session, process, admin)
    gs_url = process.cvs_url
    guideline_id = process.guideline_id
    await session.delete(process)
    await session.flush()
    await refresh_guideline_evaluation_flag(session, guideline_id)
    await session.commit()
    await discard_process_applications(gs_url)


async def list_member_processes_for_group(
    session: AsyncSession,
    *,
    group_id: uuid.UUID,
    viewer: User,
) -> list[EvaluationProcessRead]:
    """Processes created by current members of the given work group."""
    member_ids_result = await session.execute(
        select(WorkGroupMember.user_id).where(WorkGroupMember.group_id == group_id)
    )
    member_ids = list(member_ids_result.scalars().all())
    if not member_ids:
        return []

    result = await session.execute(
        select(EvaluationProcess)
        .where(EvaluationProcess.created_by_id.in_(member_ids))
        .order_by(EvaluationProcess.created_at.desc())
    )
    processes = list(result.scalars().all())
    context = await load_process_list_context(session, processes, viewer)
    return [
        await to_read(session, process, viewer, context=context)
        for process in processes
    ]
