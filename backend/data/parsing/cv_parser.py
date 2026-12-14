import io
import json
import os
import re
from functools import lru_cache

import pandas as pd
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

# Section labels as they appear in the spreadsheet's group-header banner row.
SECTION_EDUCACION_MEDIA = "EDUCACIÓN MEDIA"
SECTION_TITULO_TECNICO = "TITULO TÉCNICO"
SECTION_PREGRADO = "PREGRADO"
SECTION_POSTITULO = "POSTITULO"
SECTION_POSTGRADO = "POSTGRADO"
SECTION_CURSO = "CURSO"
SECTION_EXPERIENCIA_LABORAL = "EXPERIENCIA LABORAL"

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"

SKILL_EXTRACTION_PROMPT = """\
Eres un analista de recursos humanos. Para cada experiencia laboral que se te \
entrega, extrae la lista de habilidades profesionales que demuestra.

Reglas:
- Devuelve una habilidad por elemento, en español, como sustantivo o frase corta \
(por ejemplo "Litigación penal", "Redacción de informes jurídicos").
- Extrae solo habilidades respaldadas por el cargo o la descripción; no inventes.
- Entre 3 y 10 habilidades por experiencia. Si la descripción no permite inferir \
ninguna habilidad, devuelve una lista vacía para esa experiencia.
- Responde con un arreglo JSON que tenga exactamente un elemento por experiencia, \
en el mismo orden en que se entregan.

Experiencias:
"""

# One skills list per experience, in the order the experiences were sent.
_SKILLS_RESPONSE_SCHEMA = {
    "type": "ARRAY",
    "items": {
        "type": "ARRAY",
        "items": {"type": "STRING"},
    },
}

_DEDUP_SUFFIX_RE = re.compile(r"\.\d+$")
_SLOT_SUFFIX_RE = re.compile(r"_\d+$")


@lru_cache(maxsize=None)
def get_genai_client() -> genai.Client:
    """Build the Gemini client once.

    Vertex AI mode and the target project/location come from the environment
    (`GOOGLE_GENAI_USE_VERTEXAI`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`),
    so no API key is needed — authentication uses application default credentials."""

    return genai.Client()


def extract_skills(experiences: list[dict]) -> list[list[str]]:
    """Ask Gemini for the skills demonstrated by each of one applicant's
    experiences, returning one skills list per experience in the same order.

    Sends the whole CV in a single request rather than one call per experience,
    which keeps the number of requests to one per applicant."""

    if not experiences:
        return []

    prompt = SKILL_EXTRACTION_PROMPT + json.dumps(
        [
            {
                "job_title": experience["job_title"],
                "description": experience["description"],
            }
            for experience in experiences
        ],
        ensure_ascii=False,
        indent=2,
    )

    response = get_genai_client().models.generate_content(
        model=os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL),
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=_SKILLS_RESPONSE_SCHEMA,
            temperature=0,
        ),
    )

    skills_per_experience = json.loads(response.text)

    if len(skills_per_experience) != len(experiences):
        raise ValueError(
            f"Skill extraction returned {len(skills_per_experience)} results "
            f"for {len(experiences)} experiences."
        )

    return skills_per_experience


def load_cv_spreadsheet(spreadsheet: bytes) -> tuple[pd.DataFrame, pd.Series]:
    """Read the spreadsheet bytes into the applicant DataFrame and the
    group-header banner row that labels each column's section.

    The file is an HTML table despite its .xls extension, so it's read with
    `pd.read_html`. Each read gets a fresh buffer, since `read_html` consumes
    the one it's given."""

    df = pd.read_html(io.BytesIO(spreadsheet), header=0)[1]
    banner = (
        pd.read_html(io.BytesIO(spreadsheet), header=None)[0]
        .iloc[0]
        .reset_index(drop=True)
    )

    return df, banner


def _base_field_name(column: str) -> str:
    """Strip pandas' duplicate-column suffix (`.1`) and the slot number
    suffix (`_3`) from a column name, leaving the repeating field name
    shared by every slot in a section (e.g. `Institución_2.1` -> `Institución`)."""

    name = _DEDUP_SUFFIX_RE.sub("", column)
    name = _SLOT_SUFFIX_RE.sub("", name)

    return name


def _detect_slot_template(field_names: list[str]) -> int:
    """Detect how many columns make up one repeating slot in a section, by
    finding the shortest prefix length whose field-name sequence repeats
    for the entire section. Falls back to treating the whole section as a
    single slot if no repeating cycle is found."""

    total_columns = len(field_names)

    for cols_per_slot in range(1, total_columns + 1):

        if total_columns % cols_per_slot != 0:
            continue

        template = field_names[:cols_per_slot]
        repeats_cleanly = all(
            field_names[i] == template[i % cols_per_slot] for i in range(total_columns)
        )

        if repeats_cleanly:
            return cols_per_slot

    return total_columns


def _section_column_indices(banner: pd.Series, section: str) -> list[int]:
    return [i for i, label in enumerate(banner) if label == section]


def section_slots(
    df: pd.DataFrame, banner: pd.Series, row: pd.Series, section: str
) -> list[dict]:
    """Return one dict per slot in `section` for this row, each mapping the
    section's field names (e.g. `Institución`, `Cargo`) to that slot's value.
    The number of slots and columns per slot are detected from the actual
    columns present, not hardcoded, so the parser adapts to spreadsheet
    exports with a different number of entries per section."""

    column_indices = _section_column_indices(banner, section)

    if not column_indices:
        return []

    field_names = [_base_field_name(str(df.columns[i])) for i in column_indices]
    cols_per_slot = _detect_slot_template(field_names)
    num_slots = len(column_indices) // cols_per_slot

    slots = []
    # Positional reads straight from the array: `row.iloc` per cell made this
    # the slowest step of parsing a large export.
    values = row.to_numpy()

    for slot_index in range(num_slots):

        slot_start = slot_index * cols_per_slot
        slot_fields = field_names[:cols_per_slot]
        slot_column_indices = column_indices[slot_start : slot_start + cols_per_slot]

        slot = {
            field_name: values[column_index]
            for field_name, column_index in zip(slot_fields, slot_column_indices)
        }

        slots.append(slot)

    return slots


def _clean(value: object) -> object | None:

    if pd.isna(value):
        return None

    return value


def _clean_int(value: object) -> int | None:

    value = _clean(value)

    if value is None:
        return None

    return int(value)


def _parse_month_period(value: object) -> str | None:

    value = _clean(value)

    if value is None or value == "Al Presente":
        return None

    month, year = value.split("/")

    return f"{year}-{month}"


_TITULACION_DATE_RE = re.compile(r"^\s*(\d{1,2})/(\d{1,2})/(\d{4})\b")


def _parse_titulacion_date(value: object) -> str | None:
    """ "DD/MM/YYYY H:MM:SS" -> "YYYY-MM-DD". Anything that is not a date is
    treated as no date: the export also writes the degree's status in this
    field ("Egresado", "En curso", "Incompleta", "Congelado", "-")."""

    value = _clean(value)

    if value is None:
        return None

    match = _TITULACION_DATE_RE.match(str(value))

    if not match:
        return None

    day, month, year = match.groups()

    return f"{year}-{month}-{day}"


def _first_present(row: pd.Series, *names: str) -> object | None:
    """The value of the first of `names` that is a column of the export. The
    portal has named the location columns both ways ("Nombre Comuna" and
    "ubicNombreComuna"); a missing column reads as no value."""

    for name in names:
        if name in row.index:
            return row[name]

    return None


def parse_profile(row: pd.Series) -> dict:

    name_parts = [
        _clean(row["Nombre Registral"]),
        _clean(row["Primer Apellido"]),
        _clean(row["Segundo Apellido"]),
    ]

    full_name = " ".join(part for part in name_parts if part)

    location_parts = [
        _clean(_first_present(row, "Nombre Comuna", "ubicNombreComuna")),
        _clean(_first_present(row, "Nombre Región", "ubicNombreRegion")),
    ]

    location = ", ".join(part for part in location_parts if part)

    return {
        "full_name": full_name,
        "location": location,
    }


def read_work_experience(
    df: pd.DataFrame, banner: pd.Series, row: pd.Series
) -> list[dict]:
    """The applicant's experiences as the spreadsheet holds them, without the
    skills (which need Gemini): what `find_parse_problems` can run offline."""

    experiences = []

    for slot in section_slots(df, banner, row, SECTION_EXPERIENCIA_LABORAL):

        job_title = _clean(slot["Cargo"])

        if job_title is None:
            continue

        experiences.append(
            {
                "job_title": job_title,
                "company": _clean(slot["Institución/Empresa "]),
                "start_date": _parse_month_period(slot["Período Ingreso"]),
                "end_date": _parse_month_period(slot["Período Fin"]),
                "description": _clean(slot["Descripción función/Responsabilidad"])
                or "",
            }
        )

    return experiences


def parse_work_experience(
    df: pd.DataFrame, banner: pd.Series, row: pd.Series
) -> list[dict]:

    experiences = read_work_experience(df, banner, row)

    # One Gemini call per applicant fills in the skills for every experience.
    for experience, skills in zip(experiences, extract_skills(experiences)):
        experience["skills"] = skills

    return experiences


def _parse_degree_slots(
    df: pd.DataFrame,
    banner: pd.Series,
    row: pd.Series,
    section: str,
    level: str,
    degree_field: str = "Título",
) -> list[dict]:

    entries = []

    for slot in section_slots(df, banner, row, section):

        institution = _clean(slot["Institución"])

        if institution is None:
            continue

        entries.append(
            {
                "level": level,
                "degree": _clean(slot.get(degree_field)),
                "institution": institution,
                "field_of_study": _clean(slot.get("Area Estudio")),
                "graduation_date": _parse_titulacion_date(slot.get("Fecha Titulación")),
            }
        )

    return entries


def _parse_postgrado_education(
    df: pd.DataFrame, banner: pd.Series, row: pd.Series
) -> list[dict]:

    entries = []

    for slot in section_slots(df, banner, row, SECTION_POSTGRADO):

        institution = _clean(slot["Institución"])

        if institution is None:
            continue

        entries.append(
            {
                "level": "postgrado",
                "degree": _clean(slot["Nombre"]),
                "institution": institution,
                "field_of_study": _clean(slot.get("Area Estudio")),
                "graduation_date": None,
            }
        )

    return entries


def _parse_educacion_media(
    df: pd.DataFrame, banner: pd.Series, row: pd.Series
) -> list[dict]:

    entries = []

    for slot in section_slots(df, banner, row, SECTION_EDUCACION_MEDIA):

        institution = _clean(slot["Institución"])

        if institution is None:
            continue

        degree = _clean(slot.get("Especialización")) or _clean(
            slot.get("Tipo Educación Media")
        )
        graduation_year = _clean_int(slot.get("Año Finalización"))

        entries.append(
            {
                "level": "media",
                "degree": degree,
                "institution": institution,
                "field_of_study": None,
                "graduation_date": str(graduation_year) if graduation_year else None,
            }
        )

    return entries


def parse_education(df: pd.DataFrame, banner: pd.Series, row: pd.Series) -> list[dict]:

    education = []

    education.extend(
        _parse_degree_slots(
            df,
            banner,
            row,
            SECTION_TITULO_TECNICO,
            level="tecnico",
            degree_field="Título",
        )
    )

    education.extend(
        _parse_degree_slots(
            df, banner, row, SECTION_PREGRADO, level="pregrado", degree_field="Titulo"
        )
    )

    education.extend(_parse_postgrado_education(df, banner, row))
    education.extend(_parse_educacion_media(df, banner, row))

    return education


def parse_certifications(
    df: pd.DataFrame, banner: pd.Series, row: pd.Series
) -> list[dict]:

    certifications = []

    for slot in section_slots(df, banner, row, SECTION_POSTITULO):

        name = _clean(slot["Nombre"])

        if name is None:
            continue

        certifications.append(
            {
                "name": name,
                "institution": _clean(slot.get("Institución")),
                "hours": _clean_int(slot.get("Num Horas")),
            }
        )

    for slot in section_slots(df, banner, row, SECTION_CURSO):

        name = _clean(slot["Nombre"])

        if name is None:
            continue

        certifications.append(
            {
                "name": name,
                "institution": _clean(slot.get("Institución")),
                "hours": _clean_int(slot.get("Num Horas")),
                "year": _clean_int(slot.get("Año")),
            }
        )

    return certifications


def parse_cv(df: pd.DataFrame, banner: pd.Series, row: pd.Series) -> dict:

    return {
        "id": int(row["Num Postulación"]),
        "profile": parse_profile(row),
        "work_experience": parse_work_experience(df, banner, row),
        "education": parse_education(df, banner, row),
        "certifications": parse_certifications(df, banner, row),
    }


# Values converted by the parser, per section: (slot field that marks the slot
# as filled, fields converted with their converter). Mirrors the parse_* steps
# above so a bad value is reported with its column instead of as a bare error.
_CONVERTED_FIELDS = {
    SECTION_EXPERIENCIA_LABORAL: (
        "Cargo",
        {"Período Ingreso": _parse_month_period, "Período Fin": _parse_month_period},
    ),
    SECTION_EDUCACION_MEDIA: ("Institución", {"Año Finalización": _clean_int}),
    SECTION_POSTITULO: ("Nombre", {"Num Horas": _clean_int}),
    SECTION_CURSO: ("Nombre", {"Num Horas": _clean_int, "Año": _clean_int}),
}

_PARSE_STEPS = (
    ("profile", parse_profile),
    ("work_experience", read_work_experience),
    ("education", parse_education),
    ("certifications", parse_certifications),
)


def _cell(value: object) -> str | None:

    value = _clean(value)

    return None if value is None else str(value)


def find_parse_problems(df: pd.DataFrame, banner: pd.Series) -> list[dict]:
    """Everything `parse_cv` would fail on, found without calling Gemini, so a
    spreadsheet can be rejected before a run starts instead of failing inside
    the preprocessing job.

    One dict per problem: `row` (1-based position among the applicants),
    `applicant_id` (the raw `Num Postulación`), `kind` (`missing_column`,
    `invalid_value` or `unexpected`), `column`, `value` and, for `unexpected`,
    the exception text in `detail`. A row that cannot be parsed for a reason
    not listed field by field still surfaces as `unexpected`."""

    problems = []

    for position, (_, row) in enumerate(df.iterrows(), start=1):

        applicant_id = _cell(row.get("Num Postulación"))

        def report(kind: str, column: str | None, value=None, detail=None) -> None:
            problems.append(
                {
                    "row": position,
                    "applicant_id": applicant_id,
                    "kind": kind,
                    "column": column,
                    "value": _cell(value) if value is not None else None,
                    "detail": detail,
                }
            )

        if "Num Postulación" not in row.index:
            report("missing_column", "Num Postulación")
        else:
            try:
                int(row["Num Postulación"])
            except (TypeError, ValueError):
                report("invalid_value", "Num Postulación", row["Num Postulación"])

        reported = len(problems)

        for section, (marker, converters) in _CONVERTED_FIELDS.items():
            for slot_number, slot in enumerate(
                section_slots(df, banner, row, section), start=1
            ):
                if marker not in slot or _clean(slot[marker]) is None:
                    continue
                for field, convert in converters.items():
                    if field not in slot:
                        continue
                    try:
                        convert(slot[field])
                    except (TypeError, ValueError, AttributeError):
                        report("invalid_value", f"{field}_{slot_number}", slot[field])

        for step, parse in _PARSE_STEPS:
            try:
                parse(df, banner, row) if step != "profile" else parse(row)
            except KeyError as error:
                report("missing_column", str(error.args[0]))
            except Exception as error:
                # Already reported field by field above.
                if len(problems) > reported:
                    continue
                report("unexpected", None, detail=f"{step}: {error!r}")

    return problems


def main(spreadsheet: bytes) -> list[dict]:
    """Parse the raw bytes of the CV spreadsheet into one dict per applicant.

    Loading the spreadsheet from wherever it is stored is the caller's job; this
    module only understands its format."""

    df, banner = load_cv_spreadsheet(spreadsheet)

    return [parse_cv(df, banner, row) for _, row in df.iterrows()]
