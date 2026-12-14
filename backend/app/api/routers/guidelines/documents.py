"""Guideline documents stored as JSON in GCS."""

from __future__ import annotations

import asyncio
import logging

from fastapi import HTTPException, status
from pydantic import ValidationError

from app.db import Guideline
from app.schemas.guideline import GuidelineContent
from app.services.gcs import (
    GcsDownloadError,
    GcsNotConfiguredError,
    GcsUploadError,
    download_guideline_json,
    guideline_gs_url,
    guideline_object_exists,
    upload_guideline_json,
)

logger = logging.getLogger("app.guidelines")


async def _upload_content(guideline_id: str, content: GuidelineContent) -> str:
    body = content.model_dump_json().encode("utf-8")
    try:
        return await asyncio.to_thread(
            upload_guideline_json, guideline_id=guideline_id, content=body
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    except GcsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except GcsUploadError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)
        ) from exc


def _draft_gs_url(draft_id: str) -> str:
    """Resolve a `/generate-draft` id to its gs:// URL, server-side."""
    try:
        return guideline_gs_url(draft_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    except GcsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc


async def _assert_draft_exists(gs_url: str) -> None:
    """400 unless a generated draft is really stored at `gs_url`."""
    try:
        exists = await asyncio.to_thread(guideline_object_exists, gs_url)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    except GcsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except GcsDownloadError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)
        ) from exc
    if not exists:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El borrador de la pauta ya no está disponible.",
        )


async def _download_content(gs_url: str) -> GuidelineContent:
    try:
        body = await asyncio.to_thread(download_guideline_json, gs_url)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    except GcsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except GcsDownloadError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)
        ) from exc

    try:
        return GuidelineContent.model_validate_json(body)
    except ValidationError as exc:
        logger.exception("Guideline document at %s is malformed", gs_url)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="El documento de la pauta está dañado.",
        ) from exc


async def _write_guideline_content(
    guideline: Guideline, content: GuidelineContent
) -> str:
    """Persist `content` as the guideline's new live, user-edited document.

    The frozen `url_system` draft is never touched by this — every attached
    process reads the guideline's own `url`, so there's nothing further to
    mirror.
    """
    gs_url = await _upload_content(f"{guideline.id}_user", content)
    guideline.url = gs_url
    guideline.url_user = gs_url
    guideline.name = content.name
    guideline.score = content.puntaje_maximo
    return gs_url
