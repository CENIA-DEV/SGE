"""`/guidelines/generate-draft` and discarding an unsaved draft."""

from __future__ import annotations

import asyncio
import logging
import uuid

from fastapi import Depends, HTTPException, Path, status
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routers.guidelines.documents import _draft_gs_url, _upload_content
from app.api.routers.guidelines.generation import (
    _adapt_generated_content,
    _run_gemini,
)
from app.api.routers.guidelines.helpers import _urls_referenced_elsewhere
from app.api.routers.guidelines.routers import router
from app.db import User, get_async_session
from app.schemas.guideline import DRAFT_ID_PATTERN, GuidelineDraftResponse
from app.schemas.guideline_generation import GuidelineRequest
from app.services.gcs import GcsError, delete_guideline_json
from app.services.gemini_service import generate_guideline
from app.users import current_active_user

logger = logging.getLogger("app.guidelines")


# `/generate-draft` below is the only generation route. Gemini's raw
# stage/factor shape is not exposed on its own, and the coverage audit (with
# its `/generate-with-audit` route and the helpers behind it in
# gemini_service) was removed: an unused route is still reachable surface.


@router.post("/generate-draft", response_model=GuidelineDraftResponse)
async def generate_guideline_draft_endpoint(
    payload: GuidelineRequest,
    _user: User = Depends(current_active_user),
) -> GuidelineDraftResponse:
    """Generate a guideline with Gemini and adapt it to the pauta editor's
    own factor/subfactor/criterio + score shape, ready to POST to
    `/guidelines`. The zero-score content is uploaded to GCS immediately so
    it can later become the guideline's `url_system` verbatim, without
    creating any DB row here."""
    generated = await _run_gemini(
        generate_guideline,
        job_description=payload.job_description,
        staff_category=payload.staff_category,
    )
    try:
        content = _adapt_generated_content(generated)
    except ValidationError as exc:
        logger.exception("Gemini output failed to adapt to a guideline draft")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="El generador devolvió una pauta con un formato inesperado.",
        ) from exc
    draft_id = f"draft-{uuid.uuid4().hex}"
    await _upload_content(draft_id, content)
    # Return the id, not the URL: the client echoes this back as
    # GuidelineCreate.system_draft_id and the server re-derives the URL.
    return GuidelineDraftResponse(**content.model_dump(), draft_id=draft_id)


@router.delete("/drafts/{draft_id}", status_code=status.HTTP_204_NO_CONTENT)
async def discard_guideline_draft(
    draft_id: str = Path(pattern=DRAFT_ID_PATTERN),
    _user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    """Delete the GCS object behind a `/generate-draft` result the user threw
    away without saving — nothing else ever collects it.

    Best-effort: a closed tab never calls this, so the bucket still wants a
    lifecycle rule over the guidelines prefix as a backstop.
    """
    gs_url = _draft_gs_url(draft_id)
    # On first save the draft becomes that guideline's frozen `url_system`;
    # deleting it afterwards would break GET .../system-version.
    if await _urls_referenced_elsewhere(session, {gs_url}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este borrador ya se guardó como pauta.",
        )
    try:
        await asyncio.to_thread(delete_guideline_json, gs_url)
    except (ValueError, GcsError):
        # GcsError, not just GcsDeleteError: an unconfigured bucket must not
        # turn a best-effort cleanup into a 500.
        logger.exception("Orphan guideline draft left at %s", gs_url)
