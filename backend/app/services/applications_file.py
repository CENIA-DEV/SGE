"""Helpers for applications (postulaciones) spreadsheet files."""

from __future__ import annotations

import logging
import unicodedata
from dataclasses import dataclass
from html.parser import HTMLParser
from typing import Iterable, Sequence

from app.schemas.evaluation_process import (
    ApplicantsFileProblem,
    ApplicantsFileProblemExample,
    ApplicantsFileValidation,
)

logger = logging.getLogger("app.applications_file")

# An applicants sheet is identified by its email column (RUT as fallback):
# counting filled cells there skips the trailing notes, totals and
# formatting-only rows a plain row count picks up, and skips auxiliary sheets
# (instructions, catalogs) altogether.
_EMAIL_HEADER_CONTAINS = ("email", "mail", "correo")
_RUT_HEADER_PREFIXES = ("rut",)
_RUT_HEADER_CONTAINS = ("rolunico",)


def count_applicant_rows(filename: str, content: bytes) -> int:
    """Count applicants. Returns 0 when the file cannot be counted.

    Only the portal's HTML-table export is read: it is the one format accepted
    at upload (`looks_like_applicants_export`), and every stored spreadsheet is
    one since the fixed `applicants.xls` name the pipeline reads.
    """
    try:
        count = _count_html_rows(content)
    except Exception:
        logger.exception("Could not count applicants in %s", filename)
        return 0
    if not count:
        logger.warning("Could not count applicants in %s (no applicants)", filename)
    return count


def looks_like_applicants_export(content: bytes) -> bool:
    """Whether the bytes are the applications portal's HTML-table export.

    The only shape the pipeline can read (`pandas.read_html`), so a real xlsx
    is rejected at upload instead of failing inside a Cloud Run job.
    """
    head = content[:4096].lstrip().lower()
    return head.startswith((b"<!doctype html", b"<html", b"<table", b"<?xml"))


def _cell_text(value: object) -> str:
    return "" if value is None else str(value).strip()


def _normalize_header(value: object) -> str:
    """Fold accents and drop everything but alphanumerics.

    'R.U.T.' and 'Rut ' both become 'rut'; 'Correo Electrónico' becomes
    'correoelectronico', so the hints below can be written without accents.
    """
    decomposed = unicodedata.normalize("NFKD", _cell_text(value).lower())
    return "".join(
        ch for ch in decomposed if ch.isalnum() and not unicodedata.combining(ch)
    )


def _email_column(header: Sequence[object]) -> int | None:
    for index, cell in enumerate(header):
        text = _normalize_header(cell)
        if text and any(hint in text for hint in _EMAIL_HEADER_CONTAINS):
            return index
    return None


def _has_rut_column(header: Sequence[object]) -> bool:
    for cell in header:
        text = _normalize_header(cell)
        if not text:
            continue
        if text.startswith(_RUT_HEADER_PREFIXES):
            return True
        if any(hint in text for hint in _RUT_HEADER_CONTAINS):
            return True
    return False


@dataclass(frozen=True)
class _SheetCount:
    """What one sheet contributes, seen through each identification strategy."""

    rows: int
    emails: int
    has_email: bool
    has_rut: bool


def _count_sheet(rows: Iterable[Sequence[object]]) -> _SheetCount:
    """Count the data rows and the filled email cells of one sheet.

    The first non-empty row is the header; blank rows anywhere are ignored, so
    a sheet holding only a header (or nothing) yields 0 without consuming the
    header of the next one.
    """
    row_count = 0
    email_count = 0
    header: Sequence[object] | None = None
    email_index: int | None = None
    for row in rows:
        if not any(_cell_text(cell) for cell in row):
            continue
        if header is None:
            header = row
            email_index = _email_column(header)
            continue
        row_count += 1
        if email_index is not None and email_index < len(row):
            if _cell_text(row[email_index]):
                email_count += 1
    return _SheetCount(
        rows=row_count,
        emails=email_count,
        has_email=email_index is not None,
        has_rut=header is not None and _has_rut_column(header),
    )


def _count_sheets(sheets: Iterable[Iterable[Sequence[object]]]) -> int:
    """Sum the applicants of every applicants sheet in a workbook.

    Applicants are often split across sheets (one per stage, per region, ...),
    so all of them are counted, not just the active one. Sheets without an
    email column fall back to a RUT column, and if no sheet declares either,
    every sheet's rows are counted rather than silently reporting zero for a
    workbook that simply names its columns differently.
    """
    from_emails = 0
    from_rut_sheets = 0
    from_all_sheets = 0
    matched_email = False
    matched_rut = False
    for rows in sheets:
        counted = _count_sheet(rows)
        from_all_sheets += counted.rows
        if counted.has_email:
            matched_email = True
            from_emails += counted.emails
        if counted.has_rut:
            matched_rut = True
            from_rut_sheets += counted.rows
    if matched_email:
        return from_emails
    if matched_rut:
        logger.info("No sheet declares an email column; counting RUT sheet rows")
        return from_rut_sheets
    logger.info("No sheet declares an email or RUT column; counting every sheet")
    return from_all_sheets


class _HtmlTableParser(HTMLParser):
    """Collect every <table> as a sheet of rows of cell texts."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.tables: list[list[list[str]]] = []
        self._row: list[str] | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag: str, attrs: object) -> None:
        if tag == "table":
            self.tables.append([])
        elif tag == "tr" and self.tables:
            self._row = []
        elif tag in ("td", "th") and self._row is not None:
            self._cell = []

    def handle_endtag(self, tag: str) -> None:
        if tag in ("td", "th") and self._cell is not None:
            self._row.append(" ".join("".join(self._cell).split()))
            self._cell = None
        elif tag == "tr" and self._row is not None:
            self.tables[-1].append(self._row)
            self._row = None

    def handle_data(self, data: str) -> None:
        if self._cell is not None:
            self._cell.append(data)


def _count_html_rows(content: bytes) -> int:
    """An HTML export (an .xls that is really a table dump): one sheet per table."""
    parser = _HtmlTableParser()
    parser.feed(content.decode("utf-8", errors="replace"))
    parser.close()
    return _count_sheets(parser.tables)


# Problems listed per spreadsheet and examples per problem: enough to locate
# the fix without returning one entry per row of a broken 50MB file.
_MAX_PROBLEMS = 20
_MAX_EXAMPLES = 3

_INTEGER_COLUMNS = ("Num Postulación", "Num Horas", "Año", "Año Finalización")
_PERIOD_COLUMNS = ("Período Ingreso", "Período Fin")


def _base_column(column: str) -> str:
    """'Período Fin_3' -> 'Período Fin': the slot suffix the parser adds."""
    head, _, tail = column.rpartition("_")
    return head if head and tail.isdigit() else column


def _problem_message(kind: str, column: str | None, detail: str | None) -> str:
    if kind == "missing_column":
        return (
            f"Falta la columna «{column}»: el motor la necesita para leer "
            "cada postulación."
        )
    if kind == "invalid_value":
        base = _base_column(column or "")
        if base in _PERIOD_COLUMNS:
            return (
                f"«{column}» debe tener el formato MM/AAAA (por ejemplo 03/2021) "
                "o «Al Presente»."
            )
        if base in _INTEGER_COLUMNS:
            return f"«{column}» debe ser un número entero."
        return f"«{column}» tiene un valor que el motor no puede leer."
    return f"Una postulación no se pudo leer ({detail})."


def validate_applicants_export(content: bytes) -> ApplicantsFileValidation:
    """Run the spreadsheet through the pipeline's own parser, minus Gemini.

    Uses `data/parsing/cv_parser.py` itself, not a copy of its rules, so what
    passes here is what the preprocessing job can read. Blocking (pandas reads
    a large export in seconds): call it through `asyncio.to_thread`.
    """
    # Imported here: pandas is only needed for this check, not at startup.
    from data.parsing.cv_parser import (
        SECTION_EXPERIENCIA_LABORAL,
        find_parse_problems,
        load_cv_spreadsheet,
    )

    try:
        df, banner = load_cv_spreadsheet(content)
    except Exception:
        logger.info("Applicants export could not be loaded", exc_info=True)
        return ApplicantsFileValidation(
            valid=False,
            applicant_count=0,
            problems=[
                ApplicantsFileProblem(
                    kind="structure",
                    message=(
                        "El archivo no tiene la estructura de la planilla del "
                        "portal: se esperan dos tablas, una fila con los nombres "
                        "de las secciones y, debajo, la tabla de postulantes."
                    ),
                )
            ],
        )

    # Every ranking score is computed from work experience: without the
    # section the run would tie every applicant at 0, so it is not worth one.
    if SECTION_EXPERIENCIA_LABORAL not in set(banner):
        return ApplicantsFileValidation(
            valid=False,
            applicant_count=len(df),
            problems=[
                ApplicantsFileProblem(
                    kind="missing_section",
                    message=(
                        f"Falta la sección «{SECTION_EXPERIENCIA_LABORAL}»: el "
                        "motor la necesita para calcular el ranking."
                    ),
                )
            ],
        )

    grouped: dict[tuple[str, str | None], ApplicantsFileProblem] = {}
    for found in find_parse_problems(df, banner):
        key = (found["kind"], found["column"] or found["detail"])
        problem = grouped.get(key)
        if problem is None:
            if len(grouped) >= _MAX_PROBLEMS:
                continue
            problem = grouped[key] = ApplicantsFileProblem(
                kind=found["kind"],
                column=found["column"],
                message=_problem_message(
                    found["kind"], found["column"], found["detail"]
                ),
            )
        problem.rows += 1
        if len(problem.examples) < _MAX_EXAMPLES:
            problem.examples.append(
                ApplicantsFileProblemExample(
                    row=found["row"],
                    applicant_id=found["applicant_id"],
                    value=found["value"],
                )
            )

    problems = list(grouped.values())
    return ApplicantsFileValidation(
        valid=not problems, applicant_count=len(df), problems=problems
    )


def applicants_problems_summary(validation: ApplicantsFileValidation) -> str:
    """One line for an error response: the first problems, by message."""
    shown = [problem.message for problem in validation.problems[:3]]
    more = len(validation.problems) - len(shown)
    summary = " ".join(shown)
    if more > 0:
        summary += f" (y {more} problema{'s' if more > 1 else ''} más)"
    return f"El Excel de postulaciones no se puede procesar. {summary}"
