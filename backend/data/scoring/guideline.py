"""Curricular guideline scoring with Gemini.

Evaluates each applicant's CV against the process guideline (pauta): Gemini
scores every criterion and quotes the CV verbatim as evidence. The guideline
score is independent: it is not fused with the lexical, semantic and coverage
rankings.

Pure: takes the guideline and the CVs already loaded and returns the scores;
reading and storing is the caller's job. Gemini runs through Vertex AI with the
settings of the environment, like the parsers.
"""

import json
import logging
import os
from collections.abc import Iterable
from functools import lru_cache

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ConfigDict, Field

load_dotenv()

log = logging.getLogger("scoring.guideline")

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"

# Rate limits and temporary server errors (408, 429, 5xx) are retried by the
# SDK with exponential backoff before an applicant is given up on.
GEMINI_RETRY_OPTIONS = types.HttpRetryOptions(
    attempts=5, initial_delay=2.0, max_delay=60.0
)

# Client errors that are about the setup, not about one CV (bad request,
# credentials, permissions, unknown model): every call would fail the same way,
# so the run stops instead of marking every applicant as failed.
SYSTEMIC_CLIENT_ERROR_CODES = {400, 401, 403, 404}


class GuidelineScoringError(RuntimeError):
    """The guideline score could not be computed for the run as a whole."""


# --- Guideline, as stored in the bucket (guidelines/<guideline_id>.json) -----


class GuidelineCriterion(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str | None = None
    description: str = Field(
        validation_alias="criterio",
        description="Criterion description or requirement",
    )
    score: float = Field(
        validation_alias="puntaje",
        description="Score assigned if criterion is met",
    )


class GuidelineSubfactor(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str | None = None
    name: str = Field(validation_alias="subfactor", description="Subfactor name")
    criteria: list[GuidelineCriterion] = Field(default_factory=list)


class GuidelineFactor(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str | None = None
    name: str = Field(validation_alias="factor", description="Factor name")
    max_score: float = Field(
        validation_alias="puntaje_maximo",
        description="Maximum score achievable for this factor",
    )
    min_passing_score: float | None = Field(
        default=None,
        validation_alias="puntaje_minimo_aprobacion",
        description="Minimum score required to pass if applicable",
    )
    subfactors: list[GuidelineSubfactor] = Field(default_factory=list)


class ProcessGuideline(BaseModel):
    """The guideline JSON the backend stores for a process."""

    model_config = ConfigDict(populate_by_name=True)

    name: str = Field(description="Guideline name")
    for_process_id: str | None = Field(default=None, description="Related process ID")
    system_url: str | None = Field(default=None, description="GCS storage URL")
    factors: list[GuidelineFactor] = Field(
        default_factory=list, description="List of factors"
    )


# --- Evaluation, as Gemini returns it (structured response schema) ------------


class CriterionEvaluation(BaseModel):
    criterion_description: str = Field(
        description="Exact description of the criterion from the guideline being evaluated"
    )
    assigned_points: float = Field(
        description="Score assigned to this criterion. 0.0 if not satisfied"
    )
    max_points: float = Field(description="Maximum score potential for this criterion")
    is_met: bool = Field(
        description="True if the candidate meets this criterion, False otherwise"
    )
    verbatim_evidence: str | None = Field(
        default=None,
        description=(
            "Exact excerpt extracted verbatim from the CV that supports the"
            " assigned score. None if no evidence is found"
        ),
    )


class SubfactorEvaluation(BaseModel):
    subfactor_name: str = Field(description="Name of the subfactor from the guideline")
    criteria_evaluations: list[CriterionEvaluation] = Field(
        description="Detailed evaluation for each criterion under this subfactor"
    )
    subfactor_score: float = Field(description="Points earned for this subfactor")
    subfactor_max_score: float = Field(
        description="Maximum possible points for this subfactor"
    )


class FactorEvaluation(BaseModel):
    factor_name: str = Field(
        description=(
            "Name of the evaluation stage ('Formación y Capacitación' or"
            " 'Experiencia Laboral')"
        )
    )
    subfactors: list[SubfactorEvaluation] = Field(
        description="List of evaluated subfactors within this stage"
    )
    factor_score: float = Field(description="Total points obtained in this stage")
    factor_max_score: float = Field(
        description="Maximum points possible for this stage"
    )


class CVEvaluationResponse(BaseModel):
    candidate_name: str | None = Field(
        default=None, description="Full name of the candidate if identified in CV"
    )
    evaluation_summary: str = Field(
        description=(
            "Concise synthesis of the candidate's qualification against the"
            " guideline"
        )
    )
    factors_evaluation: list[FactorEvaluation] = Field(
        description="Evaluation breakdown for both stages"
    )
    total_score: float = Field(description="Total score obtained by the candidate")
    max_total_score: float = Field(
        description="Maximum total score achievable across all criteria"
    )
    compliance_percentage: float = Field(
        ge=0.0,
        le=100.0,
        description="Overall compliance percentage: (total_score / max_total_score) * 100",
    )


EVALUATION_PROMPT = """\
Eres un Evaluador Técnico de la Comisión de Selección del Servicio Civil chileno.
Tu tarea es calificar de forma objetiva, rigurosa y auditable el CURRÍCULUM VITAE \
de un postulante aplicando la PAUTA DE EVALUACIÓN provista.

### REGLAS DE AUDITORÍA Y CALIFICACIÓN:
1. **Extracción Textual de Evidencia (Verbatim Evidence)**:
   - Para cada criterio evaluado en cada subfactor, busca si el CV contiene \
antecedentes que lo acrediten.
   - Si el candidato cumple el criterio, extrae en el campo 'verbatim_evidence' la \
cita textual EXACTA del CV (sin modificar puntuación, mayúsculas ni redacción).
   - Si no existe evidencia en el CV o no cumple el criterio, 'verbatim_evidence' \
debe ser null y 'assigned_points' debe ser 0.0.
   - Queda estrictamente prohibido resumir, parafrasear o inventar evidencia.

2. **Asignación de Puntajes**:
   - Cada subfactor contiene criterios ordenados de mayor a menor exigencia.
   - Asigna puntaje únicamente a los criterios que cuenten con respaldo textual \
verificable.
   - Define una escala consistente (por ejemplo: si un subfactor tiene un valor \
estándar, asigna los puntos correspondientes al tramo acreditado).

3. **Consistencia de Totales**:
   - La suma de puntos asignados en los subfactores debe coincidir con \
'factor_score' de cada etapa, y la suma de estas con 'total_score'.
   - 'compliance_percentage' debe ser exactamente \
(total_score / max_total_score) * 100.

### PAUTA DE EVALUACIÓN APLICABLE:
{guideline}

### CURRÍCULUM VITAE DEL POSTULANTE:
{cv}
"""


@lru_cache(maxsize=None)
def get_genai_client() -> genai.Client:
    """Build the Gemini client once.

    Vertex AI mode and the target project/location come from the environment
    (`GOOGLE_GENAI_USE_VERTEXAI`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`),
    so no API key is needed — authentication uses application default credentials.
    Transient errors are retried as set in `GEMINI_RETRY_OPTIONS`."""

    return genai.Client(
        http_options=types.HttpOptions(retry_options=GEMINI_RETRY_OPTIONS)
    )


def parsed_cv(cv: dict) -> dict:
    """The CV as parsed from the applicant's row, without `enriched_data`.

    The enriched CV also carries the ESCO occupations and skills inferred from
    each experience. Those texts come from the graph, not from the applicant,
    so they must not reach Gemini as part of the CV: it could quote them as
    "verbatim evidence" of something the applicant never wrote."""

    return {key: value for key, value in cv.items() if key != "enriched_data"}


def evaluate_cv(cv: dict, guideline: ProcessGuideline) -> CVEvaluationResponse:
    """Score one CV against the guideline with Gemini, criterion by criterion,
    with verbatim CV quotes as evidence. Only the parsed CV is sent (see
    `parsed_cv`). Raises ValueError when Gemini returns no valid evaluation."""

    prompt = EVALUATION_PROMPT.format(
        guideline=guideline.model_dump_json(indent=2),
        cv=json.dumps(parsed_cv(cv), ensure_ascii=False, indent=2),
    )

    response = get_genai_client().models.generate_content(
        model=os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL),
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=CVEvaluationResponse,
            # 0.0 for deterministic scoring and exact verbatim quote matching.
            temperature=0.0,
        ),
    )

    if not isinstance(response.parsed, CVEvaluationResponse):
        finish_reason = (
            response.candidates[0].finish_reason if response.candidates else None
        )
        raise ValueError(
            f"Gemini returned no valid evaluation (finish_reason={finish_reason})"
        )

    return response.parsed


def main(guideline: dict, cvs: Iterable[dict]) -> list[dict]:
    """Evaluate every CV against the guideline.

    `guideline` is the guideline JSON as stored in the bucket; `cvs` is consumed
    once, so it may be a generator. Returns one entry per applicant,
    `{"cv_id", "score", "evaluation", "error"}`: evaluated applicants first, by
    descending score, with Gemini's per-criterion breakdown in `evaluation`.

    A failure is never stored as a score. An applicant Gemini could not
    evaluate (no valid answer, or a transient error that outlived its retries)
    gets `score` and `evaluation` None and the reason in `error`, and goes last.
    Setup errors (credentials, permissions, unknown model) and a run where no
    applicant could be evaluated raise `GuidelineScoringError`, so the job
    fails instead of reporting a ranking of failures."""

    process_guideline = ProcessGuideline.model_validate(guideline)

    cv_ids = []
    results = {}

    for cv in cvs:

        cv_ids.append(cv["id"])

        try:
            evaluation = evaluate_cv(cv, process_guideline)

        except errors.ClientError as exc:
            if exc.code in SYSTEMIC_CLIENT_ERROR_CODES:
                raise GuidelineScoringError(
                    f"Gemini rejected the request ({exc.code}); stopping, every "
                    f"applicant would fail the same way: {exc}"
                ) from exc
            results[cv["id"]] = (None, f"{type(exc).__name__}: {exc}")
            continue

        except (errors.ServerError, ValueError) as exc:
            results[cv["id"]] = (None, f"{type(exc).__name__}: {exc}")
            continue

        results[cv["id"]] = (evaluation.model_dump(), None)
        log.info(
            "cv %s evaluated: %s/%s",
            cv["id"],
            evaluation.total_score,
            evaluation.max_total_score,
        )

    return rank_entries(cv_ids, results)


def rank_entries(
    cv_ids: list[int],
    results: dict[int, tuple[dict | None, str | None]],
    missing_error: str = "no result for this applicant",
) -> list[dict]:
    """The stored guideline scores, shared by the online path (`main`) and the
    workflow's batch job so both rank and fail the same way.

    `results` maps each cv_id to (evaluation, error), exactly one of them set;
    an id missing from it fails with `missing_error`. Returns one
    `{"cv_id", "score", "evaluation", "error"}` per applicant: evaluated ones
    first by descending `total_score`, then the failed ones with `score` and
    `evaluation` None. Raises GuidelineScoringError when none was evaluated,
    so a run of failures is never stored as a ranking."""

    evaluated = []
    failed = []

    for cv_id in cv_ids:

        evaluation, error = results.get(cv_id, (None, missing_error))

        if evaluation is None:
            log.warning("cv %s could not be evaluated: %s", cv_id, error)
            failed.append(
                {"cv_id": cv_id, "score": None, "evaluation": None, "error": error}
            )
        else:
            evaluated.append(
                {
                    "cv_id": cv_id,
                    "score": evaluation["total_score"],
                    "evaluation": evaluation,
                    "error": None,
                }
            )

    if failed and not evaluated:
        raise GuidelineScoringError(
            f"none of the {len(failed)} applicants could be evaluated; "
            f"last error: {failed[-1]['error']}"
        )

    if failed:
        log.warning(
            "%d of %d applicants could not be evaluated", len(failed), len(cv_ids)
        )

    evaluated.sort(key=lambda entry: entry["score"], reverse=True)

    return evaluated + failed
