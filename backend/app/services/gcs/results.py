"""Run outputs the pipeline writes (results, scores, enriched data) and the
narratives the backend stores next to them."""

from __future__ import annotations

from google.cloud.exceptions import NotFound

from app.services.gcs.applications import normalize_process_folder_url
from app.services.gcs.core import (
    ENRICHED_CVS_FOLDER,
    ENRICHED_DATA_FOLDER,
    ENRICHED_JOB_PROFILE_FILENAME,
    GUIDELINE_SCORES_PATH,
    MAX_ENRICHED_JSON_BYTES,
    MAX_NARRATIVE_JSON_BYTES,
    MAX_RESULTS_JSON_BYTES,
    NARRATIVES_FOLDER,
    RESULTS_FILENAME,
    GcsDownloadError,
    GcsUploadError,
    _applications_folder,
    _require_bucket_name,
    _storage_client,
    logger,
    parse_gs_url,
)


def results_gs_url(process_folder_url: str) -> str:
    """Where the pipeline writes a run's ranking, inside its process folder."""
    return f"{normalize_process_folder_url(process_folder_url)}/{RESULTS_FILENAME}"


def guideline_scores_gs_url(process_folder_url: str) -> str:
    """Where the pipeline writes each candidate's evaluation against the pauta."""
    return f"{normalize_process_folder_url(process_folder_url)}/{GUIDELINE_SCORES_PATH}"


def results_object_exists(gs_url: str) -> bool:
    """Whether a run's results.json actually exists at `gs_url`.

    The completion callback checks this before marking a process `completed`:
    the notice only says the pipeline reached its last step, so without this an
    aborted run would advertise a ranking that 502s on every open.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_applications_folder()}/",
    )

    try:
        return bool(_storage_client().bucket(bucket_name).blob(object_path).exists())
    except Exception as exc:
        logger.exception("GCS existence check failed for %s", gs_url)
        raise GcsDownloadError("No es posible verificar los resultados.") from exc


def download_results_json(gs_url: str) -> bytes:
    """Download a run's results.json.

    Confined to the configured bucket and applications folder, like every other
    reader here. The size cap is not about untrusted input — the pipeline writes
    this file — but a ranking far past it means something went wrong upstream,
    and loading it would take the API process down with it.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_applications_folder()}/",
    )

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        blob.reload()
        if blob.size is not None and blob.size > MAX_RESULTS_JSON_BYTES:
            raise GcsDownloadError("Los resultados superan el máximo de 10 MB.")
        content = blob.download_as_bytes()
    except GcsDownloadError:
        raise
    except Exception as exc:
        logger.exception("GCS download failed for %s", gs_url)
        raise GcsDownloadError("No es posible descargar los resultados.") from exc

    return content


def enriched_job_profile_gs_url(process_folder_url: str) -> str:
    """Where the pipeline writes the enriched job profile of a run."""
    folder = normalize_process_folder_url(process_folder_url)
    return f"{folder}/{ENRICHED_DATA_FOLDER}/{ENRICHED_JOB_PROFILE_FILENAME}"


def enriched_cv_gs_url(process_folder_url: str, cv_id: int) -> str:
    """Where the pipeline writes one applicant's enriched CV.

    `cv_id` is an int (the applicant number the pipeline names the file by), so
    it cannot carry a slash or `..` into the object path.
    """
    folder = normalize_process_folder_url(process_folder_url)
    return f"{folder}/{ENRICHED_DATA_FOLDER}/{ENRICHED_CVS_FOLDER}/{int(cv_id)}.json"


def download_enriched_json(gs_url: str) -> bytes | None:
    """Download an enriched CV or job profile; None when it does not exist.

    Confined to the configured bucket and applications folder, and size-capped
    for the same reason as `download_results_json`. A missing object is not an
    error here: it means the run was for other applicants, or never enriched.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_applications_folder()}/",
    )

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        blob.reload()
        if blob.size is not None and blob.size > MAX_ENRICHED_JSON_BYTES:
            raise GcsDownloadError(
                "Los datos del postulante superan el máximo de 10 MB."
            )
        content = blob.download_as_bytes()
    except NotFound:
        return None
    except GcsDownloadError:
        raise
    except Exception as exc:
        logger.exception("GCS download failed for %s", gs_url)
        raise GcsDownloadError(
            "No es posible descargar los datos del postulante."
        ) from exc

    return content


def narrative_gs_url(process_folder_url: str, cv_id: int) -> str:
    """Where the backend stores the narrative explanation of one applicant.

    Written by the backend, not by the pipeline, the first time the applicant
    is explained; later requests read it back instead of calling Gemini again.
    """
    folder = normalize_process_folder_url(process_folder_url)
    return f"{folder}/{NARRATIVES_FOLDER}/{int(cv_id)}.json"


def download_narrative_json(gs_url: str) -> bytes | None:
    """Download a stored narrative; None when the applicant has none yet.

    Confined to the configured bucket and applications folder.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_applications_folder()}/",
    )

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        blob.reload()
        if blob.size is not None and blob.size > MAX_NARRATIVE_JSON_BYTES:
            raise GcsDownloadError("La explicación guardada supera el máximo de 1 MB.")
        content = blob.download_as_bytes()
    except NotFound:
        return None
    except GcsDownloadError:
        raise
    except Exception as exc:
        logger.exception("GCS download failed for %s", gs_url)
        raise GcsDownloadError("No es posible descargar la explicación.") from exc

    return content


def upload_narrative_json(gs_url: str, content: bytes) -> None:
    """Store an applicant's narrative, replacing any previous one.

    Confined to the configured bucket and applications folder.
    """
    bucket_name, object_path = parse_gs_url(
        gs_url,
        expected_bucket=_require_bucket_name(),
        expected_prefix=f"{_applications_folder()}/",
    )

    if len(content) > MAX_NARRATIVE_JSON_BYTES:
        raise ValueError("La explicación supera el máximo de 1 MB.")

    try:
        blob = _storage_client().bucket(bucket_name).blob(object_path)
        blob.upload_from_string(content, content_type="application/json")
    except Exception as exc:
        logger.exception("GCS upload failed for %s", gs_url)
        raise GcsUploadError("No es posible guardar la explicación.") from exc

    logger.info("Stored narrative at %s", gs_url)
