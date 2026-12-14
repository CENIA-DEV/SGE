import json
import os
from functools import lru_cache

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"

JOB_PROFILE_PROMPT = """\
Eres un analista de recursos humanos. A partir del texto de un perfil de cargo \
que se te entrega, extrae la información estructurada del puesto.

Reglas:
- "job_title": el nombre del cargo tal como aparece en el texto.
- "description": un resumen en prosa, de un solo párrafo, que cubra las \
responsabilidades, el contexto y las condiciones de trabajo del cargo.
- "required_skills": las habilidades profesionales que exige el cargo, una por \
elemento, en español, como sustantivo o frase corta (por ejemplo \
"Asesoría jurídica", "Derecho administrativo"). Considera tanto los requisitos \
declarados explícitamente como las habilidades que se desprenden de las funciones \
y responsabilidades descritas. Entrega entre 8 y 15 habilidades.
- Extrae solo información respaldada por el texto; no inventes.

Perfil de cargo:
"""

_JOB_PROFILE_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "job_title": {"type": "STRING"},
        "description": {"type": "STRING"},
        "required_skills": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["job_title", "description", "required_skills"],
}


@lru_cache(maxsize=None)
def get_genai_client() -> genai.Client:
    """Build the Gemini client once.

    Vertex AI mode and the target project/location come from the environment
    (`GOOGLE_GENAI_USE_VERTEXAI`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`),
    so no API key is needed — authentication uses application default credentials."""

    return genai.Client()


def main(job_profile_text: str) -> dict:
    """Parse free-form job profile text into the structured profile the
    evaluation pipeline expects: job_title, description and required_skills."""

    response = get_genai_client().models.generate_content(
        model=os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL),
        contents=JOB_PROFILE_PROMPT + job_profile_text,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=_JOB_PROFILE_RESPONSE_SCHEMA,
            temperature=0,
        ),
    )

    return json.loads(response.text)
