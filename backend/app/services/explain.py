"""Narrative explanation of one applicant's scores and ranking.

Takes the applicant's entry of a run's results.json, the enriched CV and the
enriched job profile, and asks Gemini (Vertex AI, through the shared client of
`gemini_service`) for a Spanish narrative of why the applicant got those
scores and that position. Nothing is re-scored: Gemini explains the ranks and
scores the pipeline already produced.

Each narrative is generated once: `get_applicant_narrative` returns the one
stored in the process folder (`narratives/<cv_id>.json`) when there is one,
and otherwise generates it and stores it for the next request.

Every call here is blocking (Cloud Storage and Gemini); callers run them off
the event loop with `asyncio.to_thread`, like the guideline generator.
"""

import json
import logging

from google.genai import types
from pydantic import ValidationError

from app.core.config import get_settings
from app.schemas.evaluation_process import ApplicantNarrative, EvaluationResultEntry
from app.services.gcs import (
    GcsError,
    download_enriched_json,
    download_narrative_json,
    enriched_cv_gs_url,
    enriched_job_profile_gs_url,
    narrative_gs_url,
    upload_narrative_json,
)
from app.services.gemini_service import GeminiGenerationError, get_client

logger = logging.getLogger("app.explain")


class ApplicantDataNotFoundError(LookupError):
    """An enriched file the explanation needs is not in the process folder."""


class ApplicantDataUnreadableError(RuntimeError):
    """An enriched file exists but is not the JSON object the pipeline writes."""


# What each score means, sent with every number so Gemini reads it on its own
# scale. Kept in line with the scale texts in frontend/lib/evaluation-metrics.ts.
SCORE_MEANINGS = {
    "lexical": (
        "Coincidencia literal de palabras (BM25) entre las experiencias laborales y "
        "el perfil del cargo; promedio de las 3 mejores experiencias. No tiene tope: "
        "solo es comparable con otros postulantes del mismo proceso."
    ),
    "semantic": (
        "Similitud de significado (embeddings) entre las experiencias laborales y el "
        "perfil del cargo; promedio de las 3 mejores experiencias. Va de 0 a 1."
    ),
    "coverage": (
        "Proporción, de 0 a 1, del peso de las habilidades ESCO del perfil que "
        "aparecen en el currículum. Las habilidades explícitas del perfil pesan 1,0; "
        "las esenciales de su ocupación 0,6 y las opcionales 0,3."
    ),
    "fusion": (
        "Puntaje final: suma 1/(60 + posición) de cada uno de los tres criterios. "
        "Define el orden del ranking. El máximo, 3/61 ≈ 0,0492, lo tendría quien "
        "quedara primero en los tres."
    ),
}

SKILL_COVERAGE_MEANING = (
    "Habilidades ESCO del perfil del cargo que el currículum cubre "
    '("covered_skills") y que no cubre ("missing_skills"). "kind" indica por qué '
    'el perfil la pide: "explicit" si la declara el perfil (peso 1,0), '
    '"essential" si es esencial para la ocupación del perfil (peso 0,6) y '
    '"optional" si es opcional para esa ocupación (peso 0,3). El puntaje de '
    "cobertura es el peso cubierto dividido por el peso total."
)

NARRATIVE_PROMPT = """\
Eres un analista que apoya a evaluadores del Servicio Civil de Chile en procesos \
de selección. Recibirás, en JSON, el perfil del cargo, el currículum de una \
persona postulante, y los puntajes y posiciones que obtuvo en el ranking \
automático del proceso, con el significado de cada puntaje.

Escribe, en español y para un evaluador o evaluadora sin formación técnica, una \
explicación general de por qué obtuvo esos puntajes y esa posición.

Reglas:
- Usa únicamente la información del JSON. No inventes habilidades, experiencias, \
cargos ni cifras.
- Interpreta cada puntaje según su significado ("meaning"): los puntajes léxico y \
semántico solo son comparables dentro de este proceso; no los presentes como \
porcentajes ni como notas absolutas.
- Para hablar de habilidades usa solo "covered_skills" y "missing_skills": \
menciona como cubiertas únicamente las de "covered_skills" y como faltantes \
únicamente las de "missing_skills", indicando si son explícitas del perfil, \
esenciales u opcionales. Prioriza las de mayor peso.
- Explica la posición final a partir de las posiciones en cada criterio, no de \
los puntajes brutos.
- Es un apoyo para leer el currículum, no un veredicto: no recomiendes contratar \
ni descartar.
- "summary": un párrafo de 2 a 4 oraciones con lo esencial.
- "strengths": de 1 a 4 frases sobre lo que favoreció su posición.
- "gaps": de 0 a 4 frases sobre lo que la perjudicó.

Datos:
"""


# Coverage weight of a job profile skill by kind. Mirrors backend/data/scoring/
# coverage.py (the backend cannot import the pipeline packages): keep in sync.
SKILL_WEIGHTS = {"explicit": 1.0, "essential": 0.6, "optional": 0.3}


def _job_profile_skills(job_profile: dict) -> dict[str, dict]:
    """{uri: {"label", "kind", "weight"}} for the enriched job profile's ESCO
    skills. `kind` is "explicit" (stated in the job description) or the ESCO
    relation to the profile's detected occupation ("essential" / "optional").
    A skill reached several ways keeps its highest weight, as in coverage."""

    enriched = job_profile.get("enriched_data") or {}
    skills: dict[str, dict] = {}

    def add(uri: str | None, label: str | None, kind: str) -> None:
        if not uri:
            return
        current = skills.get(uri)
        if current is None or SKILL_WEIGHTS[kind] > current["weight"]:
            skills[uri] = {"label": label, "kind": kind, "weight": SKILL_WEIGHTS[kind]}

    for skill in enriched.get("explicitSkills", []):
        add(skill.get("conceptUri"), skill.get("prefLabel"), "explicit")

    for skill in (enriched.get("inferredSkills") or {}).get("skills", []):
        kind = "essential" if skill.get("relationType") == "ESSENTIAL" else "optional"
        add(skill.get("skillUri"), skill.get("skillLabel"), kind)

    return skills


def _cv_skill_uris(cv: dict) -> set[str]:
    """Every ESCO skill URI the enriched CV reaches, stated or inferred, across
    all its work experiences — the set coverage matches the profile against."""

    uris: set[str] = set()

    for experience in cv.get("enriched_data", []):
        for skill in experience.get("explicitSkills", []):
            uris.add(skill.get("conceptUri"))
        for skill in (experience.get("inferredSkills") or {}).get("skills", []):
            uris.add(skill.get("skillUri"))

    uris.discard(None)
    return uris


def skill_coverage(cv: dict, job_profile: dict) -> dict:
    """The job profile skills the CV covers and the ones it lacks, each with
    its kind and coverage weight, heaviest first. This is what the coverage
    score measures, so Gemini can name the actual skills instead of guessing."""

    profile_skills = _job_profile_skills(job_profile)
    cv_uris = _cv_skill_uris(cv)

    ordered = sorted(
        profile_skills.items(),
        key=lambda item: (-item[1]["weight"], item[1]["label"] or ""),
    )

    return {
        "covered_skills": [skill for uri, skill in ordered if uri in cv_uris],
        "missing_skills": [skill for uri, skill in ordered if uri not in cv_uris],
    }


def build_context(
    entry: EvaluationResultEntry, cv: dict, job_profile: dict, applicant_count: int
) -> dict:
    """What Gemini receives: the job profile, the applicant's work experience,
    the profile skills the CV covers and lacks, and the applicant's ranks and
    scores from results.json, each with its meaning."""

    return {
        "skill_coverage": {
            **skill_coverage(cv, job_profile),
            "meaning": SKILL_COVERAGE_MEANING,
        },
        "job_profile": {
            "job_title": job_profile.get("job_title"),
            "description": job_profile.get("description"),
            "required_skills": job_profile.get("required_skills", []),
        },
        "applicant": {
            "full_name": entry.full_name,
            "work_experience": [
                {
                    "job_title": experience.get("job_title"),
                    "company": experience.get("company"),
                    "start_date": experience.get("start_date"),
                    "end_date": experience.get("end_date"),
                    "description": experience.get("description"),
                    "skills": experience.get("skills", []),
                }
                for experience in cv.get("work_experience", [])
            ],
        },
        "ranking": {
            "final_rank": entry.rank,
            "applicant_count": applicant_count,
            "fusion": {
                "score": entry.fusion_score,
                "meaning": SCORE_MEANINGS["fusion"],
            },
            **{
                system: {
                    **getattr(entry, system).model_dump(),
                    "meaning": SCORE_MEANINGS[system],
                }
                for system in ("lexical", "semantic", "coverage")
            },
        },
    }


def explain_applicant(
    entry: EvaluationResultEntry, cv: dict, job_profile: dict, applicant_count: int
) -> ApplicantNarrative:
    """Ask Gemini for the narrative of one applicant's result.

    Raises `GeminiNotConfiguredError` when Gemini is not configured and
    `GeminiGenerationError` when the call fails or returns no valid narrative;
    neither message carries SDK or auth internals."""

    context = build_context(entry, cv, job_profile, applicant_count)
    # Outside the try: a missing configuration must stay GeminiNotConfiguredError.
    client = get_client()

    try:
        response = client.models.generate_content(
            model=get_settings().gemini_model,
            contents=NARRATIVE_PROMPT
            + json.dumps(context, ensure_ascii=False, indent=2),
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=ApplicantNarrative,
                temperature=0,
            ),
        )
    except Exception as exc:
        logger.exception("Gemini generate_content (explanation) failed")
        raise GeminiGenerationError(
            "No es posible generar la explicación en este momento."
        ) from exc

    parsed = response.parsed
    if not isinstance(parsed, ApplicantNarrative):
        finish_reason = None
        if response.candidates:
            finish_reason = response.candidates[0].finish_reason
        logger.error(
            "Gemini returned no parseable explanation (finish_reason=%s)",
            finish_reason,
        )
        raise GeminiGenerationError(
            "El generador no devolvió una explicación válida. Intenta nuevamente."
        )

    return parsed


def _load_enriched(gs_url: str, missing_message: str) -> dict:
    """One enriched file of the run, parsed. Raises ApplicantDataNotFoundError
    when it is absent and ApplicantDataUnreadableError when it is not a JSON
    object."""

    content = download_enriched_json(gs_url)

    if content is None:
        raise ApplicantDataNotFoundError(missing_message)

    try:
        parsed = json.loads(content)
    except ValueError as exc:
        logger.exception("Unreadable enriched file %s", gs_url)
        raise ApplicantDataUnreadableError(
            "Los datos del postulante no se pudieron leer."
        ) from exc

    if not isinstance(parsed, dict):
        logger.error("Enriched file %s is not a JSON object", gs_url)
        raise ApplicantDataUnreadableError(
            "Los datos del postulante no se pudieron leer."
        )

    return parsed


def _load_stored_narrative(gs_url: str) -> ApplicantNarrative | None:
    """The stored narrative, or None when there is none or it cannot be used.

    A stored file that no longer parses (hand-edited, or an older shape) is
    treated as missing, so it is regenerated instead of failing every request.
    """

    content = download_narrative_json(gs_url)

    if content is None:
        return None

    try:
        return ApplicantNarrative.model_validate_json(content)
    except ValidationError:
        logger.warning("Stored narrative at %s is unreadable; regenerating", gs_url)
        return None


def get_applicant_narrative(
    process_folder_url: str, entry: EvaluationResultEntry, applicant_count: int
) -> ApplicantNarrative:
    """The narrative of one applicant, from the bucket when already stored.

    Otherwise reads the enriched CV and job profile of the run, asks Gemini
    for the narrative, stores it in `narratives/<cv_id>.json` and returns it.
    A failure to store is logged and does not fail the request: the narrative
    was generated, it will just be generated again next time.

    Raises `ApplicantDataNotFoundError`, `ApplicantDataUnreadableError`,
    `GcsError` and the `gemini_service` errors for the caller to map."""

    stored_url = narrative_gs_url(process_folder_url, entry.cv_id)

    stored = _load_stored_narrative(stored_url)
    if stored is not None:
        return stored

    cv = _load_enriched(
        enriched_cv_gs_url(process_folder_url, entry.cv_id),
        "No se encontraron los datos de este postulante.",
    )
    job_profile = _load_enriched(
        enriched_job_profile_gs_url(process_folder_url),
        "No se encontró el perfil del cargo de este proceso.",
    )

    narrative = explain_applicant(entry, cv, job_profile, applicant_count)

    try:
        upload_narrative_json(
            stored_url, narrative.model_dump_json(indent=2).encode("utf-8")
        )
    except (GcsError, ValueError):
        logger.exception("Could not store the narrative at %s", stored_url)

    return narrative
