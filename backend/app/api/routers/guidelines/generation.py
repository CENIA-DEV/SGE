"""Gemini draft generation: the blocking call and adapting its output."""

from __future__ import annotations

import asyncio
import logging
import uuid

from fastapi import HTTPException, status

from app.core.config import get_settings
from app.schemas.guideline import (
    GuidelineContent,
    GuidelineCriterionSchema,
    GuidelineFactorSchema,
    GuidelineSubfactorSchema,
)
from app.schemas.guideline_generation import GuidelineEvaluationResponse
from app.services.gemini_service import (
    GeminiGenerationError,
    GeminiNotConfiguredError,
)

logger = logging.getLogger("app.guidelines")


async def _run_gemini(fn, /, **kwargs):
    """Run a blocking Gemini call off the event loop, with a timeout and
    error responses that never leak SDK/auth internals.

    `wait_for` cancels the await, not the thread: on a timeout the call keeps
    running to completion in the background. Acceptable — the thread is
    blocked on network I/O and exits on its own; a true cancellation would
    need a client-side deadline in the SDK's HttpOptions.
    """
    timeout = get_settings().gemini_timeout_seconds
    try:
        return await asyncio.wait_for(asyncio.to_thread(fn, **kwargs), timeout=timeout)
    except asyncio.TimeoutError as exc:
        logger.warning("Gemini call %s timed out after %ss", fn.__name__, timeout)
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="El generador de pautas tardó demasiado. Intenta nuevamente.",
        ) from exc
    except GeminiNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except GeminiGenerationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)
        ) from exc
    except Exception as exc:
        logger.exception("Unexpected error generating guideline")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="No es posible generar la pauta en este momento.",
        ) from exc


# Limits mirror the schema fields _adapt_generated_content populates:
# GuidelineFactorSchema.factor / GuidelineSubfactorSchema.subfactor /
# GuidelineCriterionSchema.criterio (max_length=500, schemas/guideline.py) and
# GuidelineContent.name (max_length=255). Gemini's own schema (schemas/guideline_generation.py)
# has no such caps, so an unclamped field can raise ValidationError.
_MAX_FACTOR_NAME = 500
_MAX_SUBFACTOR_NAME = 500
_MAX_CRITERION = 500
_MAX_GUIDELINE_NAME = 255


def _clean_text(value: str | None, *, limit: int, fallback: str) -> str:
    cleaned = (value or "").strip()
    return cleaned[:limit] if cleaned else fallback


def _adapt_generated_content(
    generated: GuidelineEvaluationResponse,
) -> GuidelineContent:
    """Turn Gemini's stage/factor/subfactor draft into a pauta-ready
    `GuidelineContent`: flattens the stage grouping (the pauta model has no
    concept of stages) and initializes all scores to 0. Users assign the score
    of each tier manually in the editor; the totals follow from those.
    """
    factors = [factor for stage in generated.stages for factor in stage.factors]

    content_factors: list[GuidelineFactorSchema] = []
    for factor in factors:
        criteria_specs = [
            (subfactor, criterio)
            for subfactor in factor.subfactors
            for criterio in subfactor.criteria
            # A blank criterion carries no information — drop it rather than
            # substitute a placeholder, which would violate min_length=1 if
            # left empty or be meaningless if filled in.
            if (criterio or "").strip()
        ]

        subfactor_schemas: dict[str, GuidelineSubfactorSchema] = {}
        for subfactor, criterio in criteria_specs:
            # Keyed by the *cleaned* name, or two subfactors that both clean to
            # the same fallback ("Subfactor") would collide.
            subfactor_name = _clean_text(
                subfactor.name, limit=_MAX_SUBFACTOR_NAME, fallback="Subfactor"
            )
            schema = subfactor_schemas.setdefault(
                subfactor_name,
                GuidelineSubfactorSchema(
                    id=uuid.uuid4().hex, subfactor=subfactor_name, criteria=[]
                ),
            )
            schema.criteria.append(
                GuidelineCriterionSchema(
                    id=uuid.uuid4().hex,
                    criterio=criterio.strip()[:_MAX_CRITERION],
                    puntaje=0.0,
                )
            )

        if not subfactor_schemas:
            # Every criterion under this factor was blank — nothing to score.
            continue

        content_factors.append(
            GuidelineFactorSchema(
                id=uuid.uuid4().hex,
                factor=_clean_text(
                    factor.name, limit=_MAX_FACTOR_NAME, fallback="Factor"
                ),
                # puntaje_maximo is derived from the tiers, all zero here.
                puntaje_minimo_aprobacion=0.0,
                subfactors=list(subfactor_schemas.values()),
            )
        )

    return GuidelineContent(
        name=_clean_text(
            generated.job_title, limit=_MAX_GUIDELINE_NAME, fallback="Pauta generada"
        ),
        factors=content_factors,
    )
