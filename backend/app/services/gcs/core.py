"""Shared GCS client, configuration, errors and path helpers."""

from __future__ import annotations

import logging
import re
from functools import lru_cache
from pathlib import PurePosixPath

from google.cloud import storage

from app.core.config import get_settings

logger = logging.getLogger("app.gcs")

# The portal's .xls export (an HTML table) is the only shape the pipeline reads.
ALLOWED_EXTENSIONS = frozenset({".xls"})
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB
APPLICANTS_FORMAT_ERROR = (
    "Formato no válido. Solo se permite el archivo .xls descargado directamente "
    "desde el portal."
)
MAX_GUIDELINE_JSON_BYTES = 2 * 1024 * 1024  # 2 MB
MAX_JOB_DESCRIPTION_BYTES = 1024 * 1024  # 1 MB
MAX_RESULTS_JSON_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_ENRICHED_JSON_BYTES = 10 * 1024 * 1024  # 10 MB

# Fixed names the evaluation pipeline expects inside a process folder.
APPLICANTS_FILENAME = "applicants.xls"
JOB_DESCRIPTION_FILENAME = "job_description.txt"
RESULTS_FILENAME = "results.json"
# Per-candidate breakdown against the pauta, written next to the other scorers.
GUIDELINE_SCORES_PATH = "scores/guideline.json"
ENRICHED_DATA_FOLDER = "enriched_data"
ENRICHED_JOB_PROFILE_FILENAME = "job_profile.json"
ENRICHED_CVS_FOLDER = "cvs"
NARRATIVES_FOLDER = "narratives"
MAX_NARRATIVE_JSON_BYTES = 1024 * 1024  # 1 MB

_CONTENT_TYPES = {
    ".xls": "application/vnd.ms-excel",
}

_UNSAFE_FILENAME = re.compile(r"[^\w.\-]+", re.UNICODE)
_UNSAFE_PATH_SEGMENT = re.compile(r"[^\w\-]+", re.UNICODE)
# Guideline object keys are built from ids we generate: pinned to ASCII word
# chars and `-` so no id can slip a slash or `..` into the object path.
_SAFE_GUIDELINE_ID = re.compile(r"[A-Za-z0-9_-]{1,120}")


class GcsError(RuntimeError):
    """Base for every failure raised by this module.

    The subclasses below are what callers usually catch, but every public
    function here starts with `_require_bucket_name()`, so any of them can also
    raise `GcsNotConfiguredError`. Having one base means a call site that only
    cares about "GCS did not work" cannot silently miss that case — which is
    how unconfigured buckets used to surface as a 500 instead of a 503.
    """


class GcsNotConfiguredError(GcsError):
    """Raised when GCS_BUCKET is missing."""


class GcsUploadError(GcsError):
    """Raised when the upload to GCS fails."""


class GcsDownloadError(GcsError):
    """Raised when downloading from GCS fails."""


class GcsDeleteError(GcsError):
    """Raised when deleting an object from GCS fails."""


@lru_cache(maxsize=None)
def _client_for_project(project: str | None) -> storage.Client:
    return storage.Client(project=project) if project else storage.Client()


def _storage_client() -> storage.Client:
    """The process-wide client: building one per call re-resolves credentials
    and opens a fresh HTTP session every time."""
    settings = get_settings()
    project = (settings.google_cloud_project or "").strip() or None
    return _client_for_project(project)


def _safe_filename(filename: str) -> str:
    name = PurePosixPath(filename).name.strip()
    if not name:
        raise ValueError("El nombre del archivo es obligatorio.")
    cleaned = _UNSAFE_FILENAME.sub("_", name)
    suffix = PurePosixPath(cleaned).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise ValueError(APPLICANTS_FORMAT_ERROR)
    if len(cleaned) > 200:
        # Truncate the stem only: cutting the whole name would drop the
        # extension that was just validated.
        stem = cleaned[: -len(suffix)] if suffix else cleaned
        cleaned = stem[: 200 - len(suffix)] + suffix
    return cleaned


def _safe_path_segment(text: str, *, fallback: str) -> str:
    normalized = re.sub(r"\s+", "-", (text or "").strip())
    cleaned = _UNSAFE_PATH_SEGMENT.sub("", normalized).strip("-_")
    return cleaned or fallback


def _process_folder_name(process_code: str, process_name: str) -> str:
    safe_code = _safe_path_segment(process_code, fallback="proceso")
    safe_name = _safe_path_segment(process_name, fallback="sin-nombre")
    return f"{safe_code}_{safe_name}"


def _applications_folder() -> str:
    return (get_settings().gcs_bucket_folder_applications or "applications").strip("/")


def _object_path(process_code: str, process_name: str, filename: str) -> str:
    process_folder = _process_folder_name(process_code, process_name)
    return f"{_applications_folder()}/{process_folder}/{filename}"


def _require_bucket_name() -> str:
    bucket_name = (get_settings().gcs_bucket or "").strip()
    if not bucket_name:
        raise GcsNotConfiguredError(
            "El almacenamiento de archivos no está configurado."
        )
    return bucket_name


def parse_gs_url(
    gs_url: str,
    *,
    expected_bucket: str | None = None,
    expected_prefix: str | None = None,
) -> tuple[str, str]:
    """Split a ``gs://bucket/path`` URL into its parts.

    Pass ``expected_bucket`` / ``expected_prefix`` whenever the URL could have
    originated outside this service. Without them a stored URL is a capability
    to read or delete *any* object the service account can reach, in any bucket
    — see the confinement applied by the guideline and application helpers.
    """
    cleaned = (gs_url or "").strip()
    if not cleaned.startswith("gs://"):
        raise ValueError("URL de archivo inválida.")
    without_scheme = cleaned[5:]
    bucket_name, sep, object_path = without_scheme.partition("/")
    if not sep or not bucket_name or not object_path:
        raise ValueError("URL de archivo inválida.")
    if expected_bucket is not None and bucket_name != expected_bucket:
        raise ValueError("URL de archivo inválida.")
    if expected_prefix is not None and not object_path.startswith(expected_prefix):
        raise ValueError("URL de archivo inválida.")
    # Reject traversal even inside an allowed prefix.
    if ".." in PurePosixPath(object_path).parts:
        raise ValueError("URL de archivo inválida.")
    return bucket_name, object_path
