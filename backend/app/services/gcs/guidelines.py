"""Guideline (pauta) JSON documents."""

from __future__ import annotations

from google.cloud.exceptions import NotFound

from app.core.config import get_settings
from app.services.gcs.core import (
    _SAFE_GUIDELINE_ID,
    MAX_GUIDELINE_JSON_BYTES,
    GcsDeleteError,
    GcsDownloadError,
    GcsUploadError,
    _require_bucket_name,
    _storage_client,
    logger,
    parse_gs_url,
)


def _guidelines_folder() -> str:
    return (get_settings().gcs_bucket_folder_guidelines or "guidelines").strip("/")


def _guideline_object_path(guideline_id: str) -> str:
    if not _SAFE_GUIDELINE_ID.fullmatch(guideline_id or ""):
        raise ValueError("Identificador de pauta inválido.")
    return f"{_guidelines_folder()}/{guideline_id}.json"


def guideline_gs_url(guideline_id: str) -> str:
    """The canonical gs:// URL for a guideline document.

    Lets callers derive a URL from an id instead of accepting one from a client
    — a client-supplied URL is what turned ``url_system`` into an arbitrary
    read/delete primitive.
    """
    return f"gs://{_require_bucket_name()}/{_guideline_object_path(guideline_id)}"


def upload_guideline_json(*, guideline_id: str, content: bytes) -> str:
    """Upload a guideline (pauta) JSON document and return its gs:// URL."""
    bucket_name = _require_bucket_name()

    if not content:
        raise ValueError("El documento de la pauta está vacío.")
    if len(content) > MAX_GUIDELINE_JSON_BYTES:
        raise ValueError("El documento de la pauta supera el máximo de 2 MB.")

    object_path = _guideline_object_path(guideline_id)

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        blob.upload_from_string(content, content_type="application/json")
    except Exception as exc:
        logger.exception("GCS upload failed for %s", object_path)
        raise GcsUploadError("No es posible guardar la pauta.") from exc

    gs_url = f"gs://{bucket_name}/{object_path}"
    logger.info("Uploaded guideline document to %s", gs_url)
    return gs_url


def guideline_object_exists(gs_url: str) -> bool:
    """Whether a guideline document actually exists at `gs_url`.

    Confined to the configured bucket and guidelines folder, like every other
    reader here. Used to reject a `system_draft_id` that names no object, which
    would otherwise leave a guideline permanently advertising an original
    version that 502s on every open.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_guidelines_folder()}/",
    )

    try:
        return bool(_storage_client().bucket(bucket_name).blob(object_path).exists())
    except Exception as exc:
        logger.exception("GCS existence check failed for %s", gs_url)
        raise GcsDownloadError("No es posible verificar la pauta.") from exc


def download_guideline_json(gs_url: str) -> bytes:
    """Download a guideline (pauta) JSON document.

    Confined to the configured bucket and guidelines folder: the URL comes from
    the database, where it may have been planted by a client.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_guidelines_folder()}/",
    )

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        content = blob.download_as_bytes()
    except Exception as exc:
        logger.exception("GCS download failed for %s", gs_url)
        raise GcsDownloadError("No es posible descargar la pauta.") from exc

    return content


def delete_guideline_json(gs_url: str) -> bool:
    """Delete a guideline (pauta) JSON document. Returns False when already gone.

    Confined to the configured bucket and guidelines folder — without this, a
    URL stored in `url_system` is an arbitrary-object-delete primitive.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_guidelines_folder()}/",
    )

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        blob.delete()
    except NotFound:
        logger.info("Guideline document already absent at %s", gs_url)
        return False
    except Exception as exc:
        logger.exception("GCS delete failed for %s", gs_url)
        raise GcsDeleteError("No es posible eliminar la pauta.") from exc

    logger.info("Deleted guideline document at %s", gs_url)
    return True
