"""Starting an evaluation run: stage the inputs in GCS, trigger the workflow."""

from __future__ import annotations

import asyncio
import logging
from pathlib import PurePosixPath

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.evaluation_processes.lifecycle import (
    normalize_optional_text,
    refresh_guideline_evaluation_flag,
)
from app.db import EvaluationProcess, Guideline, User, utc_now
from app.services.applications_file import (
    applicants_problems_summary,
    count_applicant_rows,
    looks_like_applicants_export,
    validate_applicants_export,
)
from app.services.gcs import (
    ALLOWED_EXTENSIONS,
    APPLICANTS_FORMAT_ERROR,
    MAX_UPLOAD_BYTES,
    GcsNotConfiguredError,
    GcsUploadError,
    applications_folder_gs_url,
    delete_applications_file,
    upload_applications_file,
    upload_job_description,
)
from app.services.workflows import (
    WorkflowsNotConfiguredError,
    WorkflowsTriggerError,
    trigger_evaluation,
)

logger = logging.getLogger("app.evaluation_processes")

_UPLOAD_CHUNK_BYTES = 1024 * 1024


async def _read_upload_within_limit(upload: UploadFile) -> bytes:
    """Read an upload into memory, rejecting anything over the size limit.

    The limit is also enforced in `app.services.gcs`, but only once the whole
    body is already in RAM: reading in chunks and stopping at the first byte
    over the cap is what keeps a multi-GB POST from taking the container down.
    """
    declared = getattr(upload, "size", None)
    if declared is not None and declared > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="El archivo supera el tamaño máximo de 50 MB.",
        )
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(_UPLOAD_CHUNK_BYTES)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="El archivo supera el tamaño máximo de 50 MB.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


async def read_applicants_upload(upload: UploadFile) -> tuple[str, bytes]:
    """The uploaded applicants spreadsheet's name and bytes, once it passes
    the cheap checks: extension, size, not empty, the portal's HTML export."""
    filename = (upload.filename or "").strip() or "applicants.xls"
    # Before reading the body: a wrong format needs no bytes to reject.
    if PurePosixPath(filename).suffix.lower() not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=APPLICANTS_FORMAT_ERROR,
        )
    content = await _read_upload_within_limit(upload)
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El archivo está vacío.",
        )
    if not looks_like_applicants_export(content):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "El archivo no es la planilla de postulaciones descargada "
                "desde el portal. Descárgala desde el portal y súbela sin "
                "abrirla ni volver a guardarla en Excel."
            ),
        )
    return filename, content


async def evaluate_process_with_file(
    session: AsyncSession,
    process: EvaluationProcess,
    upload: UploadFile | None,
    reviewer: User,
    applicant_count: int | None = None,
) -> EvaluationProcess:
    """Stage the pipeline inputs in GCS and start the evaluation workflow.

    Returns with the process in `in_evaluation`: scoring takes minutes in
    Cloud Workflows and reports back through the completion callback.

    The claim is committed under a row lock *before* anything is staged, so two
    concurrent requests cannot start two runs over the same folder. Any later
    failure rolls back to `eval_ready` and deletes the uploaded spreadsheet.

    `upload` may be None to retry a run whose spreadsheet is already stored.
    `applicant_count` is the browser's own count, trusted so the figure shown
    before evaluating cannot disagree with the stored one.
    """
    if process.status == "in_evaluation":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ya hay una evaluación en curso para este proceso.",
        )
    if process.results:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Este proceso ya fue evaluado. La pauta y el Excel quedan fijos.",
        )
    if not process.guideline_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Asocia una pauta de evaluación antes de evaluar.",
        )

    # Every CV is matched against this text: without it, silent nonsense.
    job_description = normalize_optional_text(process.required_profile)
    if not job_description:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Completa el perfil requerido del cargo antes de evaluar: "
                "el análisis curricular lo compara con cada postulación."
            ),
        )

    if upload is None and not process.cvs_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Carga un Excel de postulaciones antes de evaluar.",
        )

    # Resolved before staging: a dangling reference must fail untouched.
    # The pipeline's guideline job reads `guideline_path` and evaluates every
    # CV against this pauta (scores/guideline.json), so a process cannot be
    # evaluated without one.
    guideline = await session.get(Guideline, process.guideline_id)
    if guideline is None or not guideline.url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Asocia una pauta de evaluación antes de evaluar.",
        )

    content: bytes | None = None
    filename = ""
    if upload is not None:
        filename, content = await read_applicants_upload(upload)
        # The pipeline's own parser, before anything is claimed or staged: a
        # file it cannot read would only fail minutes later in preprocessing.
        validation = await asyncio.to_thread(validate_applicants_export, content)
        if not validation.valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=applicants_problems_summary(validation),
            )

    # The committed status is the lock against a parallel run over the same
    # folder (double click, retried POST); FOR UPDATE serialises the claim.
    locked = await session.execute(
        select(EvaluationProcess)
        .where(EvaluationProcess.id == process.id)
        .with_for_update()
    )
    if locked.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Proceso de evaluación no encontrado.",
        )
    await session.refresh(process)
    if process.status == "in_evaluation":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ya hay una evaluación en curso para este proceso.",
        )
    previous_status = process.status
    process.status = "in_evaluation"
    process.evaluation_started_at = utc_now()
    process.evaluation_error = None
    process.workflow_execution = None
    process.updated_at = utc_now()
    await session.commit()

    try:
        return await _stage_and_trigger_evaluation(
            session=session,
            process=process,
            guideline=guideline,
            reviewer=reviewer,
            content=content,
            filename=filename,
            content_type=upload.content_type if upload else None,
            job_description=job_description,
            applicant_count=applicant_count,
        )
    except HTTPException as exc:
        await _release_evaluation_claim(session, process, previous_status, exc.detail)
        raise
    except Exception as exc:
        logger.exception("Unexpected evaluate failure for process %s", process.id)
        await _release_evaluation_claim(
            session,
            process,
            previous_status,
            "No fue posible iniciar la evaluación.",
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="No fue posible iniciar la evaluación.",
        ) from exc


async def _release_evaluation_claim(
    session: AsyncSession,
    process: EvaluationProcess,
    previous_status: str,
    detail: object,
) -> None:
    """Undo the `in_evaluation` claim when the run never started."""
    process.status = (
        previous_status if previous_status != "in_evaluation" else "eval_ready"
    )
    process.evaluation_started_at = None
    process.workflow_execution = None
    process.evaluation_error = str(detail)[:2000]
    process.updated_at = utc_now()
    try:
        await session.commit()
    except Exception:
        logger.exception(
            "Failed to release evaluation claim for process %s", process.id
        )
        await session.rollback()


async def _discard_upload(gs_url: str | None) -> None:
    """Delete a spreadsheet uploaded by a run that never started.

    Best effort: masking the caller's original failure is worse than an orphan.
    """
    if not gs_url:
        return
    try:
        await asyncio.to_thread(delete_applications_file, gs_url)
    except Exception:
        logger.exception("Failed to clean up orphaned upload %s", gs_url)


async def _stage_and_trigger_evaluation(
    *,
    session: AsyncSession,
    process: EvaluationProcess,
    guideline: Guideline,
    reviewer: User,
    content: bytes | None,
    filename: str,
    content_type: str | None,
    job_description: str,
    applicant_count: int | None,
) -> EvaluationProcess:
    """Upload the pipeline inputs and start the workflow.

    Split out so every exit from here is covered by the caller's rollback of
    the `in_evaluation` claim.
    """
    uploaded_url: str | None = None

    # One try/except: same failure modes throughout (503 / 502), and the
    # caller only needs to know the run did not start.
    try:
        gs_url = process.cvs_url
        if content is not None:
            gs_url = await asyncio.to_thread(
                upload_applications_file,
                process_code=process.code,
                process_name=process.name,
                filename=filename,
                content=content,
                content_type=content_type,
            )
            uploaded_url = gs_url
        # Not passed along: the workflow reads it from the process folder.
        await asyncio.to_thread(
            upload_job_description,
            process_code=process.code,
            process_name=process.name,
            text=job_description,
        )
        applications_url = await asyncio.to_thread(
            applications_folder_gs_url,
            process_code=process.code,
            process_name=process.name,
        )
    except ValueError as exc:
        await _discard_upload(uploaded_url)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except GcsNotConfiguredError as exc:
        await _discard_upload(uploaded_url)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except GcsUploadError as exc:
        await _discard_upload(uploaded_url)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        logger.exception("Unexpected evaluate upload failure")
        await _discard_upload(uploaded_url)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="No es posible guardar el archivo de postulaciones.",
        ) from exc

    # Persisted before the trigger so a failed start can be retried without
    # re-uploading the spreadsheet.
    if content is not None:
        if applicant_count is not None and applicant_count >= 0:
            process.applicant_count = applicant_count
        else:
            try:
                process.applicant_count = await asyncio.to_thread(
                    count_applicant_rows, filename, content
                )
            except Exception:
                logger.exception("Failed to count applicant rows for %s", filename)
                process.applicant_count = 0
    process.cvs_url = gs_url
    process.updated_at = utc_now()
    await session.flush()
    # Alongside the cvs_url it reads, so the freeze holds even if the
    # trigger below fails.
    await refresh_guideline_evaluation_flag(session, process.guideline_id)
    await session.commit()

    try:
        execution = await asyncio.to_thread(
            trigger_evaluation,
            process_id=str(process.id),
            process_path=applications_url,
            reviewer_email=reviewer.email,
            guideline_path=guideline.url,
        )
    except WorkflowsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except WorkflowsTriggerError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    process.workflow_execution = execution
    process.updated_at = utc_now()
    await session.commit()
    await session.refresh(process)
    return process
