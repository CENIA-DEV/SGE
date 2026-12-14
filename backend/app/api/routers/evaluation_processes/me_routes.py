"""`/me/evaluation-processes`: the current user's own processes (owner-only)."""

from __future__ import annotations

import asyncio
import uuid

from fastapi import Depends, File, Form, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.evaluation_processes.evaluation import (
    evaluate_process_with_file,
    read_applicants_upload,
)
from app.api.routers.evaluation_processes.lifecycle import (
    apply_update,
    create_process_for_user,
    get_process_or_404,
    refresh_guideline_evaluation_flag,
    require_owner_access,
)
from app.api.routers.evaluation_processes.results import (
    read_applicant_explanation,
    read_applicant_profile,
    read_guideline_scores,
    read_process_results,
)
from app.api.routers.evaluation_processes.routers import me_router
from app.api.routers.evaluation_processes.serialization import (
    load_process_list_context,
    to_read,
)
from app.api.routers.evaluation_processes.storage import (
    backfill_applicant_count,
    discard_process_applications,
    download_process_applications,
)
from app.db import EvaluationProcess, User, get_async_session
from app.schemas.evaluation_process import (
    ApplicantExplanation,
    ApplicantProfile,
    ApplicantsFileValidation,
    EvaluationProcessCreate,
    EvaluationProcessRead,
    EvaluationProcessUpdate,
    EvaluationResults,
    GuidelineScores,
)
from app.services.applications_file import validate_applicants_export
from app.users import current_active_user

# —— Me endpoints (owner-only) ——


@me_router.get("", response_model=list[EvaluationProcessRead])
async def list_my_processes(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[EvaluationProcessRead]:
    result = await session.execute(
        select(EvaluationProcess)
        .where(EvaluationProcess.created_by_id == user.id)
        .order_by(EvaluationProcess.created_at.desc())
    )
    processes = list(result.scalars().all())
    context = await load_process_list_context(session, processes, user)
    return [
        await to_read(session, process, user, context=context) for process in processes
    ]


@me_router.post(
    "",
    response_model=EvaluationProcessRead,
    status_code=status.HTTP_201_CREATED,
)
async def create_my_process(
    payload: EvaluationProcessCreate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationProcessRead:
    process = await create_process_for_user(session, user, payload)
    return await to_read(session, process, user)


@me_router.get("/{process_id}", response_model=EvaluationProcessRead)
async def get_my_process(
    process_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationProcessRead:
    process = await get_process_or_404(session, process_id)
    await require_owner_access(session, process, user)
    await backfill_applicant_count(session, process)
    return await to_read(session, process, user)


@me_router.patch("/{process_id}", response_model=EvaluationProcessRead)
async def update_my_process(
    process_id: uuid.UUID,
    payload: EvaluationProcessUpdate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationProcessRead:
    process = await get_process_or_404(session, process_id)
    await require_owner_access(session, process, user)
    await apply_update(session, process, payload, user)
    await session.commit()
    await session.refresh(process)
    return await to_read(session, process, user)


@me_router.post("/applications/validate", response_model=ApplicantsFileValidation)
async def validate_applications_file(
    file: UploadFile = File(...),
    user: User = Depends(current_active_user),
) -> ApplicantsFileValidation:
    """Check a spreadsheet with the pipeline's parser before it is evaluated.

    Not tied to a process: the file is only staged in the browser until
    evaluate, and this lets the page say what to fix as soon as it is chosen.
    Problems come back as a 200 with `valid: false`; only a file that is not
    the portal's export at all is a 400. `/evaluate` repeats the check.
    """
    _, content = await read_applicants_upload(file)
    return await asyncio.to_thread(validate_applicants_export, content)


@me_router.post("/{process_id}/evaluate", response_model=EvaluationProcessRead)
async def evaluate_my_process(
    process_id: uuid.UUID,
    # Optional: omitted to re-run with the spreadsheet already in GCS.
    file: UploadFile | None = File(default=None),
    # Counted in the browser from the same file, so both figures agree.
    applicant_count: int | None = Form(default=None, ge=0),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationProcessRead:
    process = await get_process_or_404(session, process_id)
    await require_owner_access(session, process, user)
    process = await evaluate_process_with_file(
        session, process, file, user, applicant_count
    )
    return await to_read(session, process, user)


@me_router.get("/{process_id}/applications/download")
async def download_my_process_applications(
    process_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> Response:
    process = await get_process_or_404(session, process_id)
    await require_owner_access(session, process, user)
    return await download_process_applications(process=process)


@me_router.get("/{process_id}/guideline-scores", response_model=GuidelineScores)
async def read_my_guideline_scores(
    process_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> GuidelineScores:
    process = await get_process_or_404(session, process_id)
    await require_owner_access(session, process, user)
    return await read_guideline_scores(process)


@me_router.get("/{process_id}/applicants/{cv_id}", response_model=ApplicantProfile)
async def read_my_applicant_profile(
    process_id: uuid.UUID,
    cv_id: int,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> ApplicantProfile:
    process = await get_process_or_404(session, process_id)
    await require_owner_access(session, process, user)
    return await read_applicant_profile(process, cv_id)


@me_router.get("/{process_id}/results", response_model=EvaluationResults)
async def read_my_process_results(
    process_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> EvaluationResults:
    process = await get_process_or_404(session, process_id)
    await require_owner_access(session, process, user)
    return await read_process_results(process)


@me_router.get(
    "/{process_id}/results/{cv_id}/explanation",
    response_model=ApplicantExplanation,
)
async def read_my_applicant_explanation(
    process_id: uuid.UUID,
    cv_id: int,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> ApplicantExplanation:
    process = await get_process_or_404(session, process_id)
    await require_owner_access(session, process, user)
    return await read_applicant_explanation(process, cv_id)


@me_router.delete(
    "/{process_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_my_process(
    process_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    # Locked so the stored file and status read here are the ones deleted,
    # not a snapshot a concurrent /evaluate claim is about to change.
    process = await get_process_or_404(session, process_id, for_update=True)
    await require_owner_access(session, process, user)
    gs_url = process.cvs_url
    guideline_id = process.guideline_id
    await session.delete(process)
    await session.flush()
    await refresh_guideline_evaluation_flag(session, guideline_id)
    await session.commit()
    await discard_process_applications(gs_url)
