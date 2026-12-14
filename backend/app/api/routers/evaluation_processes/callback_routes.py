"""`/internal/evaluation-processes`: the pipeline's completion callback."""

from __future__ import annotations

import asyncio
import logging
import secrets

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.evaluation_processes.routers import (
    INTERNAL_TOKEN_HEADER,
    callback_router,
)
from app.core.config import get_settings
from app.db import EvaluationProcess, User, get_async_session, utc_now
from app.schemas.evaluation_process import EvaluationCompletionNotice
from app.services.email import (
    send_evaluation_failed_email,
    send_evaluation_ready_email,
)
from app.services.gcs import (
    GcsError,
    GcsNotConfiguredError,
    normalize_process_folder_url,
    results_gs_url,
    results_object_exists,
)

logger = logging.getLogger("app.evaluation_processes")

# —— Pipeline completion callback (shared secret, not a user session) ——


async def require_internal_token(
    token: str | None = Header(default=None, alias=INTERNAL_TOKEN_HEADER),
) -> None:
    """Authenticate the pipeline callback against the shared secret.

    With no secret configured the route refuses everything: it settles a
    process and emails its reviewer.
    """
    secret = (get_settings().internal_api_token or "").strip()
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La evaluación automática no está configurada.",
        )
    # Bytes: compare_digest raises TypeError on the non-ASCII str Starlette
    # hands back — a 500 where a 401 belongs.
    if not token or not secrets.compare_digest(
        token.encode("utf-8", "surrogateescape"), secret.encode("utf-8")
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token interno inválido.",
        )


def _escape_like(value: str) -> str:
    """Escape LIKE wildcards so `value` matches literally (escape char `\\`)."""
    for char in ("\\", "%", "_"):
        value = value.replace(char, "\\" + char)
    return value


async def process_for_folder(
    session: AsyncSession, folder_url: str
) -> EvaluationProcess:
    """The process whose applications folder this is.

    The notice carries no id, only the ``gs://`` folder. Matching on `cvs_url`
    survives a later rename; recomputing the folder name would not.
    """
    # Folder names keep `_` from the process name, and an unescaped LIKE
    # wildcard would settle the wrong process (or several, losing it to 409).
    pattern = _escape_like(folder_url) + "/%"
    result = await session.execute(
        select(EvaluationProcess).where(
            EvaluationProcess.cvs_url.like(pattern, escape="\\"),
            EvaluationProcess.is_active.is_(True),
        )
    )
    matches = list(result.scalars().all())
    if not matches:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Proceso no encontrado.",
        )
    if len(matches) > 1:
        # The folder carries the unique process code, so this means two
        # processes share one. Refuse rather than settle an arbitrary one.
        logger.error("Several processes share the applications folder %s", folder_url)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La carpeta del proceso no identifica un único proceso.",
        )
    return matches[0]


async def notify_evaluation_outcome(
    session: AsyncSession,
    process: EvaluationProcess,
    *,
    reviewer_email: str | None,
    succeeded: bool,
) -> None:
    """Email the reviewer that the run ended — the UI does not poll for it.

    Best-effort: a dead SMTP server would make the pipeline retry a run that
    already landed in the database.
    """
    recipient: User | None = None
    cleaned = (reviewer_email or "").strip().lower()
    if cleaned:
        result = await session.execute(select(User).where(User.email == cleaned))
        recipient = result.scalars().first()
    if recipient is None and process.created_by_id:
        recipient = await session.get(User, process.created_by_id)
    if recipient is None or not recipient.email:
        return

    try:
        if succeeded:
            await send_evaluation_ready_email(
                to=recipient.email,
                name=recipient.name,
                role=recipient.role,
                process_id=str(process.id),
                process_code=process.code,
                process_name=process.name,
                applicant_count=process.applicant_count,
            )
        else:
            await send_evaluation_failed_email(
                to=recipient.email,
                name=recipient.name,
                role=recipient.role,
                process_id=str(process.id),
                process_code=process.code,
                process_name=process.name,
            )
    except Exception:
        logger.exception(
            "Could not notify %s about process %s", recipient.email, process.id
        )


@callback_router.post(
    "/completed",
    dependencies=[Depends(require_internal_token)],
)
async def report_evaluation_completed(
    payload: EvaluationCompletionNotice,
    session: AsyncSession = Depends(get_async_session),
) -> dict[str, str]:
    """End the run the pipeline was executing for this process.

    Idempotent, because Workflows retries the notify step up to five times: a
    process that is no longer running answers "ignored".

    A "completed" notice without results.json answers 409, outside the retry
    predicate (429/502/503/504) on purpose: GCS is strongly consistent, so it
    means an aborted run, not a transient.
    """
    try:
        folder_url = normalize_process_folder_url(payload.process_path)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La ruta del proceso no es válida.",
        ) from exc
    except GcsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc

    process = await process_for_folder(session, folder_url)

    # A folder outlives the run that wrote it, so only a process that is
    # actually running may be settled: otherwise a late notice (or a process
    # recreated over the same folder) would publish the old run's ranking.
    if process.status != "in_evaluation":
        return {"status": "ignored"}

    succeeded = payload.status == "completed"
    if succeeded:
        results_url = results_gs_url(folder_url)
        # The notice only means the last step ran: an aborted one would leave
        # the process advertising a ranking that 502s on every open.
        try:
            exists = await asyncio.to_thread(results_object_exists, results_url)
        except GcsError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
            ) from exc
        if not exists:
            logger.error("Completion notice for %s has no results.json", process.id)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="La evaluación no dejó resultados.",
            )
        process.results = results_url
        process.status = "completed"
        process.evaluation_error = None
    else:
        # Retryable as is: spreadsheet and pauta are still attached.
        process.status = "eval_ready"
        process.evaluation_error = (
            (payload.error or "").strip() or "La evaluación no pudo completarse."
        )[:2000]

    # The run is over either way, and stale run fields would read as running.
    process.workflow_execution = None
    process.evaluation_started_at = None
    process.updated_at = utc_now()
    await session.commit()
    await session.refresh(process)

    await notify_evaluation_outcome(
        session,
        process,
        reviewer_email=payload.reviewer_email,
        succeeded=succeeded,
    )

    return {"status": "completed" if succeeded else "failed"}
