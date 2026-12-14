"""The stored applicants spreadsheet: download, recount and cleanup."""

from __future__ import annotations

import asyncio
import logging
import re
import uuid
from urllib.parse import quote

from fastapi import HTTPException, status
from fastapi.responses import Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import EvaluationProcess
from app.services.applications_file import count_applicant_rows
from app.services.gcs import (
    GcsDownloadError,
    GcsError,
    GcsNotConfiguredError,
    delete_applications_file,
    download_applications_bytes,
)

logger = logging.getLogger("app.evaluation_processes")


async def download_process_applications(
    *,
    process: EvaluationProcess,
) -> Response:
    gs_url = process.cvs_url
    if not gs_url:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Este proceso aún no tiene postulaciones asociadas.",
        )

    try:
        content, _, content_type = await asyncio.to_thread(
            download_applications_bytes,
            gs_url,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except GcsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except GcsDownloadError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    # Stored as `applicants.xls`, the only format accepted at upload.
    suffix = ".xls"
    # Starlette encodes headers as latin-1, so `filename=` stays ASCII and
    # the real name travels in the RFC 5987 `filename*` browsers prefer.
    name = (process.name or "").strip()
    ascii_name = re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("._-")[:80] or "proceso"
    utf8_name = f"{name[:80] or 'proceso'}-postulaciones{suffix}"
    disposition = (
        f'attachment; filename="{ascii_name}-postulaciones{suffix}"; '
        f"filename*=UTF-8''{quote(utf8_name, safe='')}"
    )

    return Response(
        content=content,
        media_type=content_type,
        headers={"Content-Disposition": disposition},
    )


# Already recounted (or failed to) in this worker: keeps an unreadable file
# from being downloaded again on every detail view.
_recount_attempted: set[uuid.UUID] = set()


async def backfill_applicant_count(
    session: AsyncSession, process: EvaluationProcess
) -> None:
    """Recompute the applicant count of a process stored before it was counted.

    Uploads are refused once a process is completed, so a zero written by an
    older counter would stick forever. Recounted once, on the first detail view.
    """
    if process.applicant_count or not process.cvs_url:
        return
    if process.id in _recount_attempted:
        return
    _recount_attempted.add(process.id)

    try:
        content, stored_filename, _ = await asyncio.to_thread(
            download_applications_bytes,
            process.cvs_url,
        )
        count = count_applicant_rows(stored_filename, content)
    except (ValueError, GcsError):
        logger.exception("Could not recount applicants of process %s", process.code)
        return
    if not count:
        return

    process.applicant_count = count
    await session.commit()
    await session.refresh(process)


async def discard_process_applications(gs_url: str | None) -> None:
    """Best-effort removal of the stored spreadsheet of a deleted process.

    A storage failure must not block the deletion; the URL is logged so the
    orphan can be cleaned by hand.
    """
    if not gs_url:
        return
    try:
        await asyncio.to_thread(delete_applications_file, gs_url)
    except (ValueError, GcsError):
        # Runs after the row is committed: any GcsError would 500 a done delete.
        logger.exception("Orphan applications file left at %s", gs_url)
