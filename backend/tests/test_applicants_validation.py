"""Validating an applicants export with the pipeline's own parser."""

from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routers import evaluation_processes as router
from app.services.applications_file import validate_applicants_export
from app.users import current_active_user

FIXED = ["Num Postulación", "Nombre Registral", "Primer Apellido", "Segundo Apellido"]
EXPERIENCE = [
    "Cargo",
    "Institución/Empresa ",
    "Período Ingreso",
    "Período Fin",
    "Descripción función/Responsabilidad",
]
APPLICANT = ["101", "Ana", "Pérez", "Soto"]
JOB = ["Abogada", "Servicio", "03/2020", "Al Presente", "Litigación"]


def export(fixed=FIXED, experience=EXPERIENCE, rows=((APPLICANT, JOB),)) -> bytes:
    """The portal's shape: a banner table, then the applicants table."""
    headers = fixed + [f"{name}_1" for name in experience]
    banner = (
        f'<tr><td colspan="{len(fixed)}">DATOS GENERALES</td>'
        f'<td colspan="{len(experience)}">EXPERIENCIA LABORAL</td></tr>'
    )
    body = "".join(
        "<tr>" + "".join(f"<td>{cell}</td>" for cell in data + job) + "</tr>"
        for data, job in rows
    )
    head = "".join(f"<th>{name}</th>" for name in headers)
    return (
        '<html><head><meta charset="utf-8"></head><body>'
        f"<table>{banner}</table><table><tr>{head}</tr>{body}</table>"
        "</body></html>"
    ).encode()


def test_portal_export_is_valid():
    validation = validate_applicants_export(export())

    assert validation.valid
    assert validation.applicant_count == 1
    assert validation.problems == []


def test_missing_work_experience_section_is_a_problem():
    content = export().replace(b"EXPERIENCIA LABORAL", b"OTRA SECCION")

    validation = validate_applicants_export(content)

    assert not validation.valid
    assert [p.kind for p in validation.problems] == ["missing_section"]


def test_missing_column_is_reported_once_for_every_applicant():
    renamed = [name.replace("Período Fin", "Periodo Fin") for name in EXPERIENCE]
    rows = ((APPLICANT, JOB), (["102", "Luis", "Rojas", "Díaz"], JOB))

    validation = validate_applicants_export(export(experience=renamed, rows=rows))

    assert not validation.valid
    [problem] = validation.problems
    assert problem.kind == "missing_column"
    assert problem.column == "Período Fin"
    assert problem.rows == 2
    assert [example.applicant_id for example in problem.examples] == ["101", "102"]


def test_unreadable_period_names_the_column_and_value():
    job = ["Abogada", "Servicio", "marzo 2020", "Al Presente", "Litigación"]

    validation = validate_applicants_export(export(rows=((APPLICANT, job),)))

    [problem] = validation.problems
    assert problem.kind == "invalid_value"
    assert problem.column == "Período Ingreso_1"
    assert "MM/AAAA" in problem.message
    assert problem.examples[0].value == "marzo 2020"


def test_non_numeric_applicant_id_is_reported():
    applicant = ["N/A", "Ana", "Pérez", "Soto"]

    validation = validate_applicants_export(export(rows=((applicant, JOB),)))

    [problem] = validation.problems
    assert (problem.kind, problem.column) == ("invalid_value", "Num Postulación")


def test_single_table_is_a_structure_problem():
    content = b"<html><table><tr><th>Num Postulaci\xc3\xb3n</th></tr></table></html>"

    validation = validate_applicants_export(content)

    assert not validation.valid
    assert validation.problems[0].kind == "structure"


def test_validate_route_reports_problems_without_failing():
    app = FastAPI()
    app.include_router(router.me_router)
    app.dependency_overrides[current_active_user] = lambda: SimpleNamespace(
        id="u", role="evaluador"
    )
    client = TestClient(app)
    renamed = [name.replace("Cargo", "Cargos") for name in EXPERIENCE]

    response = client.post(
        "/me/evaluation-processes/applications/validate",
        files={"file": ("postulantes.xls", export(experience=renamed))},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["valid"] is False
    assert body["problems"][0]["column"] == "Cargo"


def test_validate_route_rejects_a_file_that_is_not_the_export():
    app = FastAPI()
    app.include_router(router.me_router)
    app.dependency_overrides[current_active_user] = lambda: SimpleNamespace(
        id="u", role="evaluador"
    )

    response = TestClient(app).post(
        "/me/evaluation-processes/applications/validate",
        files={"file": ("postulantes.xls", b"PK\x03\x04 not html")},
    )

    assert response.status_code == 400
