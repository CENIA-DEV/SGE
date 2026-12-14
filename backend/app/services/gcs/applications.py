"""Applications spreadsheet and job description objects of a process folder."""

from __future__ import annotations

from pathlib import PurePosixPath

from google.cloud.exceptions import NotFound

from app.services.gcs.core import (
    _CONTENT_TYPES,
    APPLICANTS_FILENAME,
    JOB_DESCRIPTION_FILENAME,
    MAX_JOB_DESCRIPTION_BYTES,
    MAX_UPLOAD_BYTES,
    GcsDeleteError,
    GcsDownloadError,
    GcsUploadError,
    _applications_folder,
    _object_path,
    _process_folder_name,
    _require_bucket_name,
    _safe_filename,
    _storage_client,
    logger,
    parse_gs_url,
)


def upload_applications_file(
    *,
    process_code: str,
    process_name: str,
    filename: str,
    content: bytes,
    content_type: str | None = None,
) -> str:
    """Upload an applications spreadsheet and return its gs:// URL."""
    bucket_name = _require_bucket_name()

    if not content:
        raise ValueError("El archivo está vacío.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise ValueError("El archivo supera el máximo de 50 MB.")

    # Fixed, not derived from the upload: the pipeline reads `applicants.xls`
    # by that exact name. `_safe_filename` still runs to reject bad extensions.
    _safe_filename(filename)
    object_path = _object_path(process_code, process_name, APPLICANTS_FILENAME)

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        blob.upload_from_string(
            content,
            content_type=content_type or "application/octet-stream",
        )
    except Exception as exc:
        logger.exception("GCS upload failed for %s", object_path)
        raise GcsUploadError(
            "No es posible guardar el archivo de postulaciones."
        ) from exc

    gs_url = f"gs://{bucket_name}/{object_path}"
    logger.info("Uploaded applications file to %s", gs_url)
    return gs_url


def applications_folder_gs_url(*, process_code: str, process_name: str) -> str:
    """The ``gs://`` folder the evaluation pipeline reads and writes.

    Everything a run touches lives under it — the spreadsheet and job
    description it consumes, and the ``enriched_data/``, ``scores/`` and
    ``results.json`` it produces — so this single URL is what the workflow is
    handed. Derived from the process, never accepted from a client.
    """
    bucket_name = _require_bucket_name()
    process_folder = _process_folder_name(process_code, process_name)
    return f"gs://{bucket_name}/{_applications_folder()}/{process_folder}/"


def normalize_process_folder_url(gs_url: str) -> str:
    """Canonical ``gs://`` URL of a process folder, without a trailing slash.

    The pipeline echoes back the ``process_path`` we handed it, but a value
    that came from outside cannot be trusted as a lookup key: this confines it
    to the configured bucket and applications folder (rejecting traversal and
    foreign buckets) and strips the trailing slash so it compares equal to one
    derived from a stored object URL.
    """
    bucket_name, object_path = parse_gs_url(
        (gs_url or "").strip().rstrip("/"),
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_applications_folder()}/",
    )
    return f"gs://{bucket_name}/{object_path}"


def upload_job_description(
    *,
    process_code: str,
    process_name: str,
    text: str,
) -> str:
    """Upload the job profile description the pipeline reads, as UTF-8 text."""
    bucket_name = _require_bucket_name()

    content = (text or "").strip().encode("utf-8")
    if not content:
        raise ValueError("El perfil requerido del cargo está vacío.")
    if len(content) > MAX_JOB_DESCRIPTION_BYTES:
        raise ValueError("El perfil requerido del cargo supera el máximo de 1 MB.")

    process_folder = _process_folder_name(process_code, process_name)
    object_path = (
        f"{_applications_folder()}/{process_folder}/{JOB_DESCRIPTION_FILENAME}"
    )

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        blob.upload_from_string(content, content_type="text/plain; charset=utf-8")
    except Exception as exc:
        logger.exception("GCS upload failed for %s", object_path)
        raise GcsUploadError("No es posible guardar el perfil del cargo.") from exc

    gs_url = f"gs://{bucket_name}/{object_path}"
    logger.info("Uploaded job description to %s", gs_url)
    return gs_url


def download_applications_bytes(gs_url: str) -> tuple[bytes, str, str]:
    """Download a gs:// object. Returns (content, filename, content_type).

    Confined to the configured bucket and applications folder.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_applications_folder()}/",
    )
    filename = PurePosixPath(object_path).name or APPLICANTS_FILENAME
    content_type = _CONTENT_TYPES.get(
        PurePosixPath(filename).suffix.lower(),
        "application/octet-stream",
    )

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        content = blob.download_as_bytes()
    except Exception as exc:
        logger.exception("GCS download failed for %s", gs_url)
        raise GcsDownloadError("No es posible descargar el archivo.") from exc

    return content, filename, content_type


def delete_applications_file(gs_url: str) -> bool:
    """Delete a gs:// object. Returns False when it was already gone.

    Confined to the configured bucket and applications folder.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_applications_folder()}/",
    )

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        blob.delete()
    except NotFound:
        logger.info("Applications file already absent at %s", gs_url)
        return False
    except Exception as exc:
        logger.exception("GCS delete failed for %s", gs_url)
        raise GcsDeleteError("No es posible eliminar el archivo.") from exc

    logger.info("Deleted applications file at %s", gs_url)
    return True
