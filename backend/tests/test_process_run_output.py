"""Reading a finished run's pauta scores and applicant profiles from the bucket.

GCS is replaced by in-memory fakes; the payloads mirror what the pipeline
writes (`scoring/guideline.py` and `cv_parser.py`).
"""

import json
import uuid
from types import SimpleNamespace

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.api.routers import evaluation_processes as router
from app.api.routers.evaluation_processes import callback_routes, results
from app.db import get_async_session
from app.users import current_active_user
from app.services.gcs import GcsDownloadError, GcsNotConfiguredError

FOLDER = "gs://bucket/applications/proc"

EVALUATION = {
    "candidate_name": None,
    "evaluation_summary": "Cumple la formación requerida.",
    "factors_evaluation": [
        {
            "factor_name": "Formación y Capacitación",
            "subfactors": [
                {
                    "subfactor_name": "Título",
                    "criteria_evaluations": [
                        {
                            "criterion_description": "Título profesional",
                            "assigned_points": 10.0,
                            "max_points": 10.0,
                            "is_met": True,
                            "verbatim_evidence": "Ingeniero Civil",
                        }
                    ],
                    "subfactor_score": 10.0,
                    "subfactor_max_score": 10.0,
                }
            ],
            "factor_score": 10.0,
            "factor_max_score": 20.0,
        }
    ],
    "total_score": 10.0,
    "max_total_score": 20.0,
    "compliance_percentage": 50.0,
}

# Exactly what `scoring.guideline.main` returns: evaluated first, failures last.
PIPELINE_GUIDELINE_JSON = [
    {"cv_id": 7, "score": 10.0, "evaluation": EVALUATION, "error": None},
    {
        "cv_id": 3,
        "score": 15.0,
        "evaluation": {**EVALUATION, "candidate_name": "Ana Pérez"},
        "error": None,
    },
    {
        "cv_id": 9,
        "score": None,
        "evaluation": None,
        "error": "ServerError: 503 UNAVAILABLE",
    },
]


def make_process(results="gs://bucket/applications/proc/results.json"):
    return SimpleNamespace(
        id=uuid.uuid4(),
        results=results,
        cvs_url=f"{FOLDER}/postulaciones.xlsx",
    )


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def bucket(monkeypatch):
    """An in-memory bucket keyed by gs:// URL."""
    objects: dict[str, bytes] = {}

    # Patched where they are looked up: the submodules, not the package.
    monkeypatch.setattr(
        callback_routes, "normalize_process_folder_url", lambda url: url
    )
    monkeypatch.setattr(
        results, "guideline_scores_gs_url", lambda folder: f"{folder}/scores/guideline.json"
    )
    monkeypatch.setattr(
        results,
        "enriched_cv_gs_url",
        lambda folder, cv_id: f"{folder}/enriched_data/cvs/{int(cv_id)}.json",
    )
    monkeypatch.setattr(results, "results_object_exists", lambda url: url in objects)
    monkeypatch.setattr(
        callback_routes, "results_object_exists", lambda url: url in objects
    )
    monkeypatch.setattr(results, "download_results_json", lambda url: objects[url])
    monkeypatch.setattr(results, "download_enriched_json", lambda url: objects.get(url))
    return objects


# --- /guideline-scores --------------------------------------------------------


@pytest.mark.anyio
async def test_guideline_scores_parse_pipeline_output(bucket):
    bucket[f"{FOLDER}/scores/guideline.json"] = json.dumps(
        PIPELINE_GUIDELINE_JSON
    ).encode()

    scores = await router.read_guideline_scores(make_process())

    assert scores.available is True
    assert [entry.cv_id for entry in scores.entries] == [3, 7, 9]
    unevaluated = scores.entries[-1]
    assert unevaluated.score is None and unevaluated.evaluation is None
    assert unevaluated.error == "ServerError: 503 UNAVAILABLE"
    assert scores.entries[1].evaluation.candidate_name is None


@pytest.mark.anyio
async def test_guideline_scores_accept_legacy_job_output(bucket):
    # Earlier versions of the job quoted cv_id and named the breakdown `details`.
    bucket[f"{FOLDER}/scores/guideline.json"] = json.dumps(
        [{"cv_id": "10764965", "score": 10.0, "details": EVALUATION}]
    ).encode()

    scores = await router.read_guideline_scores(make_process())

    entry = scores.entries[0]
    assert entry.cv_id == 10764965
    assert entry.evaluation.total_score == 10.0


@pytest.mark.anyio
async def test_guideline_scores_missing_file_is_not_an_error(bucket):
    scores = await router.read_guideline_scores(make_process())

    assert scores.available is False
    assert scores.entries == []


@pytest.mark.anyio
async def test_guideline_scores_without_results_is_404(bucket):
    with pytest.raises(HTTPException) as exc:
        await router.read_guideline_scores(make_process(results=None))

    assert exc.value.status_code == 404


@pytest.mark.anyio
@pytest.mark.parametrize(
    "content",
    [
        b"not json",
        b'{"cv_id": 1}',
        b'[{"cv_id": "abc", "score": 1}]',
        # A score without its breakdown: an unknown shape, not "No evaluado".
        b'[{"cv_id": 1, "score": 10.0, "breakdown": {}}]',
    ],
)
async def test_guideline_scores_unreadable_is_502(bucket, content):
    bucket[f"{FOLDER}/scores/guideline.json"] = content

    with pytest.raises(HTTPException) as exc:
        await router.read_guideline_scores(make_process())

    assert exc.value.status_code == 502


@pytest.mark.anyio
@pytest.mark.parametrize(
    "error, status_code",
    [
        (ValueError("fuera del bucket"), 400),
        (GcsNotConfiguredError("sin GCS"), 503),
        (GcsDownloadError("falló"), 502),
    ],
)
async def test_guideline_scores_gcs_errors(bucket, monkeypatch, error, status_code):
    def fail(url):
        raise error

    monkeypatch.setattr(results, "results_object_exists", fail)

    with pytest.raises(HTTPException) as exc:
        await router.read_guideline_scores(make_process())

    assert exc.value.status_code == status_code


# --- /applicants/{cv_id} ------------------------------------------------------


@pytest.mark.anyio
async def test_applicant_profile_parses_cv(bucket):
    bucket[f"{FOLDER}/enriched_data/cvs/7.json"] = json.dumps(
        {
            "id": 7,
            "profile": {"full_name": "Ana Pérez", "location": "Santiago"},
            "work_experience": [{"job_title": "Analista", "skills": ["Excel"]}],
            "education": [],
            "certifications": [],
            "enriched_data": {"occupations": []},
        }
    ).encode()

    profile = await router.read_applicant_profile(make_process(), 7)

    assert profile.id == 7
    assert profile.profile.full_name == "Ana Pérez"
    assert profile.work_experience[0].job_title == "Analista"
    assert "enriched_data" not in profile.model_dump()


@pytest.mark.anyio
async def test_applicant_profile_missing_is_404(bucket):
    with pytest.raises(HTTPException) as exc:
        await router.read_applicant_profile(make_process(), 99)

    assert exc.value.status_code == 404


@pytest.mark.anyio
async def test_applicant_profile_unreadable_is_502(bucket):
    bucket[f"{FOLDER}/enriched_data/cvs/7.json"] = b"{broken"

    with pytest.raises(HTTPException) as exc:
        await router.read_applicant_profile(make_process(), 7)

    assert exc.value.status_code == 502


# --- Access control -----------------------------------------------------------
#
# The real routers and access checks, with the session and the logged-in user
# replaced: the fake session answers the process lookup and the work-group
# lookup of a limited admin, which are the only queries these endpoints make.

OWNER_ID = uuid.uuid4()
PROCESS_ID = uuid.uuid4()


def make_user(role, *, user_id=None, view_all=False, superuser=False):
    return SimpleNamespace(
        id=user_id or uuid.uuid4(),
        role=role,
        is_superuser=superuser,
        can_view_all_processes=view_all,
    )


class FakeResult:
    def __init__(self, value):
        self.value = value

    def scalar_one_or_none(self):
        return self.value

    def scalars(self):
        return SimpleNamespace(all=lambda: self.value)


class FakeSession:
    """Answers `get_process_or_404` and `admin_scoped_creator_ids`."""

    def __init__(self, process, managed_ids):
        self.process = process
        self.managed_ids = managed_ids

    async def execute(self, stmt):
        if "work_group" in str(stmt).lower():
            return FakeResult(list(self.managed_ids))
        return FakeResult(self.process)


@pytest.fixture
def client_for(bucket):
    bucket[f"{FOLDER}/scores/guideline.json"] = json.dumps(
        PIPELINE_GUIDELINE_JSON
    ).encode()
    bucket[f"{FOLDER}/enriched_data/cvs/7.json"] = json.dumps({"id": 7}).encode()

    def build(user, *, managed_ids=(), process_exists=True):
        process = make_process()
        process.id = PROCESS_ID
        process.created_by_id = OWNER_ID
        app = FastAPI()
        app.include_router(router.admin_router)
        app.include_router(router.me_router)
        app.dependency_overrides[current_active_user] = lambda: user
        app.dependency_overrides[get_async_session] = lambda: FakeSession(
            process if process_exists else None, managed_ids
        )
        return TestClient(app)

    return build


PATHS = [
    f"{{scope}}/evaluation-processes/{PROCESS_ID}/guideline-scores",
    f"{{scope}}/evaluation-processes/{PROCESS_ID}/applicants/7",
]


@pytest.mark.parametrize("path", PATHS)
@pytest.mark.parametrize(
    "user, managed_ids, scope, expected",
    [
        # Evaluator through /me: only the owner.
        (make_user("evaluador", user_id=OWNER_ID), (), "/me", 200),
        (make_user("evaluador"), (), "/me", 403),
        # Admin through /admin: global permission, or owner in their scope.
        (make_user("admin", view_all=True), (), "/admin", 200),
        (make_user("admin", superuser=True), (), "/admin", 200),
        (make_user("admin"), (OWNER_ID,), "/admin", 200),
        (make_user("admin"), (), "/admin", 403),
        # An evaluator never gets through the admin scope, even as owner.
        (make_user("evaluador", user_id=OWNER_ID), (), "/admin", 403),
        # An admin who is not the owner can't use /me, even with global access.
        (make_user("admin", view_all=True), (), "/me", 403),
    ],
)
def test_access(client_for, path, user, managed_ids, scope, expected):
    client = client_for(user, managed_ids=managed_ids)

    response = client.get(path.format(scope=scope))

    assert response.status_code == expected


@pytest.mark.parametrize("path", PATHS)
def test_unknown_process_is_404(client_for, path):
    client = client_for(make_user("admin", view_all=True), process_exists=False)

    response = client.get(path.format(scope="/admin"))

    assert response.status_code == 404
    assert response.json()["detail"] == "Proceso de evaluación no encontrado."
