"""Reading a finished run's outputs from the process folder."""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Iterator
from contextlib import contextmanager

from fastapi import HTTPException, status
from pydantic import ValidationError

from app.core.config import get_settings
from app.db import EvaluationProcess
from app.schemas.evaluation_process import (
    ApplicantExplanation,
    ApplicantProfile,
    EvaluationResultEntry,
    EvaluationResults,
    GuidelineScoreEntry,
    GuidelineScores,
)
from app.services.explain import (
    ApplicantDataNotFoundError,
    ApplicantDataUnreadableError,
    get_applicant_narrative,
)
from app.services.gcs import (
    GcsError,
    GcsNotConfiguredError,
    download_enriched_json,
    download_results_json,
    enriched_cv_gs_url,
    guideline_scores_gs_url,
    results_gs_url,
    results_object_exists,
)
from app.services.gemini_service import (
    GeminiGenerationError,
    GeminiNotConfiguredError,
)

logger = logging.getLogger("app.evaluation_processes")


def process_folder_or_404(process: EvaluationProcess) -> str:
    """The process folder of a finished run, as recorded in `cvs_url`.

    The location comes from `cvs_url`, not from the `results` column, so what
    is read can only be this process's own — and unlike a folder recomputed
    from code and name, it survives a rename. Not normalized here: callers do
    it inside `gcs_errors_as_http`, where a bad URL becomes a 400.
    """
    if not (process.results or "").strip() or not (process.cvs_url or "").strip():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Este proceso aún no tiene resultados.",
        )
    return process.cvs_url.rsplit("/", 1)[0]  # type: ignore[union-attr]


@contextmanager
def gcs_errors_as_http() -> Iterator[None]:
    """Map bucket failures to HTTP: a URL outside the bucket is a 400, a
    missing GCS setup a 503, and any other storage failure a 502."""
    try:
        yield
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    except GcsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except GcsError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)
        ) from exc


async def load_process_results(process: EvaluationProcess) -> list:
    """Read and parse a finished run's results.json from the bucket."""
    folder_url = process_folder_or_404(process)
    with gcs_errors_as_http():
        content = await asyncio.to_thread(
            download_results_json, results_gs_url(folder_url)
        )

    # A malformed ranking is upstream's fault, not the caller's — hence 502.
    try:
        parsed = json.loads(content)
    except ValueError as exc:
        logger.exception("Unreadable results.json for process %s", process.id)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Los resultados de la evaluación no se pudieron leer.",
        ) from exc
    if not isinstance(parsed, list):
        logger.error("results.json for process %s is not a list", process.id)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Los resultados de la evaluación no se pudieron leer.",
        )
    return parsed


async def read_process_results(process: EvaluationProcess) -> EvaluationResults:
    """The typed ranking of a finished run."""
    parsed = await load_process_results(process)
    try:
        entries = [EvaluationResultEntry.model_validate(item) for item in parsed]
    except ValidationError as exc:
        logger.exception("Unexpected results.json shape for process %s", process.id)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Los resultados de la evaluación no se pudieron leer.",
        ) from exc

    entries.sort(key=lambda entry: entry.rank)
    return EvaluationResults(
        process_id=process.id,
        applicant_count=len(entries),
        entries=entries,
    )


async def read_guideline_scores(process: EvaluationProcess) -> GuidelineScores:
    """Each candidate's evaluation against the pauta, from scores/guideline.json.

    Same gate as the ranking (a finished run), but the file is optional: a run
    whose pipeline skipped the pauta scorer answers 200 with `available` false,
    so the client can tell it apart from the 404s of a missing process or run.
    """
    folder_url = process_folder_or_404(process)
    with gcs_errors_as_http():
        scores_url = guideline_scores_gs_url(folder_url)
        if not await asyncio.to_thread(results_object_exists, scores_url):
            return GuidelineScores(process_id=process.id, available=False, entries=[])
        content = await asyncio.to_thread(download_results_json, scores_url)

    unreadable = HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail="La evaluación por pauta no se pudo leer.",
    )
    try:
        parsed = json.loads(content)
    except ValueError as exc:
        logger.exception("Unreadable guideline.json for process %s", process.id)
        raise unreadable from exc
    if not isinstance(parsed, list):
        logger.error("guideline.json for process %s is not a list", process.id)
        raise unreadable
    try:
        entries = [GuidelineScoreEntry.model_validate(item) for item in parsed]
    except ValidationError as exc:
        logger.exception("Unexpected guideline.json shape for process %s", process.id)
        raise unreadable from exc

    # Applicants the pipeline could not evaluate have no score: they go last.
    entries.sort(key=lambda entry: (entry.score is None, -(entry.score or 0.0)))
    return GuidelineScores(process_id=process.id, available=True, entries=entries)


async def read_applicant_profile(
    process: EvaluationProcess, cv_id: int
) -> ApplicantProfile:
    """One applicant's parsed CV, as the pipeline left it in enriched_data/cvs."""
    folder_url = process_folder_or_404(process)
    with gcs_errors_as_http():
        content = await asyncio.to_thread(
            download_enriched_json, enriched_cv_gs_url(folder_url, cv_id)
        )
    if content is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No se encontró el perfil del postulante.",
        )

    try:
        return ApplicantProfile.model_validate_json(content)
    except ValidationError as exc:
        logger.exception("Unreadable CV %s for process %s", cv_id, process.id)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="El perfil del postulante no se pudo leer.",
        ) from exc


async def read_applicant_explanation(
    process: EvaluationProcess, cv_id: int
) -> ApplicantExplanation:
    """Explain one applicant's scores and ranking in a finished run.

    The narrative comes from the process folder when it was already generated
    (`narratives/<cv_id>.json`); otherwise it is generated from the enriched CV
    and job profile with Gemini and stored there for the next request.
    """
    results = await read_process_results(process)
    entry = next((item for item in results.entries if item.cv_id == cv_id), None)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="El postulante no está en los resultados de este proceso.",
        )

    # Same folder the results were just read from (see load_process_results).
    folder_url = process.cvs_url.rsplit("/", 1)[0]  # type: ignore[union-attr]

    # `wait_for` cancels the await, not the thread (see _run_gemini in the
    # guidelines router): on a timeout the call finishes in the background,
    # and still stores the narrative it generated.
    timeout = get_settings().gemini_timeout_seconds
    try:
        narrative = await asyncio.wait_for(
            asyncio.to_thread(
                get_applicant_narrative, folder_url, entry, results.applicant_count
            ),
            timeout=timeout,
        )
    except asyncio.TimeoutError as exc:
        logger.warning("Explanation for process %s timed out", process.id)
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="La explicación tardó demasiado. Intenta nuevamente.",
        ) from exc
    except ApplicantDataNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)
        ) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc
    except GcsNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except GeminiNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="La explicación de resultados no está configurada.",
        ) from exc
    except (ApplicantDataUnreadableError, GcsError, GeminiGenerationError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)
        ) from exc

    return ApplicantExplanation(
        cv_id=entry.cv_id,
        full_name=entry.full_name,
        rank=entry.rank,
        applicant_count=results.applicant_count,
        narrative=narrative,
    )
