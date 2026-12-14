import logging
from functools import lru_cache

from google import genai
from google.genai import types
from google.genai.types import HttpOptions

from app.core.config import get_settings
from app.schemas.guideline_generation import (
    GuidelineEvaluationResponse,
    StaffCategoryEnum,
)

logger = logging.getLogger("app.gemini")


class GeminiNotConfiguredError(RuntimeError):
    """Raised when google_cloud_project is missing."""


class GeminiGenerationError(RuntimeError):
    """Raised when a Gemini call fails or returns no usable content."""


ESTAMENTO_RULES = {
    StaffCategoryEnum.AUXILIARY: {
        "education": {
            "level": "Licencia de Educación Media",
            "courses": True,
            "specialization": False,
            "postgraduate": False,
        },
        "experience": {
            "general": True,
            "technical": False,
            "professional": False,
            "leadership": False,
        },
    },
    StaffCategoryEnum.ADMINISTRATIVE: {
        "education": {
            "level": "Licencia de Educación Media",
            "courses": True,
            "specialization": False,
            "postgraduate": False,
        },
        "experience": {
            "general": True,
            "technical": False,
            "professional": False,
            "leadership": False,
        },
    },
    StaffCategoryEnum.TECHNICAL: {
        "education": {
            "level": ("Título Técnico de Nivel Medio o Superior (depende del DFL)"),
            "courses": True,
            "specialization": True,
            "postgraduate": False,
        },
        "experience": {
            "general": False,
            "technical": True,
            "professional": False,
            "leadership": False,
        },
    },
    StaffCategoryEnum.PROFESSIONAL: {
        "education": {
            "level": "Título Profesional",
            "courses": True,
            "specialization": True,
            "postgraduate": "OPCIONAL",
        },
        "experience": {
            "general": False,
            "technical": False,
            "professional": True,
            "leadership": False,
        },
    },
    StaffCategoryEnum.COORDINATOR_MANAGER: {
        "education": {
            "level": "Título Profesional",
            "courses": True,
            "specialization": True,
            "postgraduate": "OPCIONAL",
        },
        "experience": {
            "general": False,
            "technical": False,
            "professional": True,
            "leadership": True,
        },
    },
}


@lru_cache
def get_client() -> genai.Client:
    """Returns a cached Gemini client using Vertex AI / GCP auth.

    Raises GeminiNotConfiguredError rather than letting the SDK fail with an
    opaque error when google_cloud_project is unset — the same shape as
    gcs._require_bucket_name for GCS.
    """
    settings = get_settings()
    if not (settings.google_cloud_project or "").strip():
        raise GeminiNotConfiguredError(
            "La generación automática de pautas no está configurada."
        )
    return genai.Client(
        vertexai=True,
        project=settings.google_cloud_project,
        location=settings.google_cloud_location,
        http_options=HttpOptions(api_version="v1"),
    )


def generate_guideline(
    job_description: str, staff_category: StaffCategoryEnum
) -> GuidelineEvaluationResponse:
    """Generates structured evaluation guidelines using Gemini based on job descriptions and estamento rules."""
    rules = ESTAMENTO_RULES[staff_category]
    client = get_client()

    system_prompt = f"""
    Eres un especialista en Selección de Personal del Servicio Civil.
    Genera la pauta de evaluación estructurada en formato JSON para el estamento '{staff_category.value}'.

    ### MATRIZ NORMATIVA DE SUBFACTORES PARA ESTE ESTAMENTO:
    - Nivel educacional requerido: {rules['education']['level']}
    - Cursos / Capacitación: {'PERMITIDO' if rules['education']['courses'] else 'PROHIBIDO (NO incluir)'}
    - Especialización / Postítulo / Diplomado: {'PERMITIDO' if rules['education']['specialization'] else 'PROHIBIDO (NO incluir)'}
    - Postgrado (Magíster/Doctorado): {'PERMITIDO SI SE SOLICITA (OPCIONAL)' if rules['education']['postgraduate'] == 'OPCIONAL' else 'PROHIBIDO (NO incluir)'}
    - Experiencia Laboral General: {'PERMITIDO' if rules['experience']['general'] else 'PROHIBIDO (NO incluir)'}
    - Experiencia Técnica: {'PERMITIDO' if rules['experience']['technical'] else 'PROHIBIDO (NO incluir)'}
    - Experiencia Profesional: {'PERMITIDO' if rules['experience']['professional'] else 'PROHIBIDO (NO incluir)'}
    - Experiencia Liderando Equipos: {'PERMITIDO' if rules['experience']['leadership'] else 'PROHIBIDO (NO incluir)'}

    ### REGLAS DE GENERACIÓN (MATRIZ COMO BASE + COMPLEMENTO DEL PERFIL):
    1. **La Matriz como Estructura Base Obligatoria**:
       - 'education_and_training_stage': Debe incluir siempre como base el subfactor para el nivel educacional base ({rules['education']['level']}).
       - 'work_experience_stage': Debe incluir siempre como base el tipo de experiencia habilitado en la matriz para este estamento.
       - Si el perfil de entrada no especifica detalles o requisitos para estas fases, mantén los subfactores base con criterios directos de acreditación (ej. 'Cuenta con {rules['education']['level']}' vs 'No acredita {rules['education']['level']}'), sin inventar carreras ni años arbitrarios.

    2. **Complementación y Refinamiento con el Perfil**:
       - Si el texto del perfil sí describe requisitos específicos (carreras puntuales, años de experiencia, diplomados o cursos), utilízalos para enriquecer y graduar los subfactores y criterios.
       - Solo incorpora cursos o diplomados si la matriz los marca como PERMITIDO y además el perfil los solicita.
       - Si un elemento está PROHIBIDO en la matriz, queda estrictamente excluido, aun cuando el perfil lo mencione.

    3. **Estructura Estricta de Dos Fases**:
       - Genera exclusivamente 'education_and_training_stage' y 'work_experience_stage'.
       - No agregues fases ni subfactores de entrevistas, habilidades blandas, aptitudes psicolaborales ni idoneidad personal.

    4. **Criterios Graduados**:
       - Para cada subfactor generado, redacta entre 2 y 4 criterios ordenados de mayor a menor exigencia.
       - No incluyas notas numéricas, ponderaciones ni porcentajes en los criterios.
    """

    try:
        response = client.models.generate_content(
            model=get_settings().gemini_model,
            contents=[
                system_prompt,
                (
                    "Descripción y requisitos del puesto de"
                    f" trabajo:\n{job_description}"
                ),
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=GuidelineEvaluationResponse,
                temperature=0.1,
            ),
        )
    except Exception as exc:
        # SDK/auth internals (project ids, quota text, credential paths) must
        # not reach the client — only ever the generic message below.
        logger.exception("Gemini generate_content failed")
        raise GeminiGenerationError(
            "No es posible generar la pauta en este momento."
        ) from exc

    parsed = response.parsed
    if not isinstance(parsed, GuidelineEvaluationResponse):
        # None (or an unexpected shape) when Gemini returns no valid JSON — a
        # safety block or truncation — rather than raising on its own.
        finish_reason = None
        if response.candidates:
            finish_reason = response.candidates[0].finish_reason
        logger.error(
            "Gemini returned no parseable guideline (finish_reason=%s)",
            finish_reason,
        )
        raise GeminiGenerationError(
            "El generador no devolvió una pauta válida. Intenta nuevamente."
        )

    logger.debug(
        "Gemini guideline generated: education factors=%s, experience factors=%s",
        len(parsed.education_and_training_stage.factors),
        len(parsed.work_experience_stage.factors),
    )
    return parsed
