"""Bucket access for the workflow blocks — the only code that touches Cloud Storage.

The local stage packages (`parsing`, `knowledge_graph`, `scoring`) are pure:
they take loaded data and return processed data. Every block adapter (and the
local notebook) uses this module to get the inputs and store the outputs, so
the bucket layout of a selection process lives in one place:

    {process_path}/applicants.xls
    {process_path}/job_description.txt
    {process_path}/enriched_data/cvs/<cv_id>.json     parsed, then enriched in place
    {process_path}/enriched_data/job_profile.json     parsed, then enriched in place
    {process_path}/scores/<system>.json               ordered [{"cv_id", "score"}, ...]
    {process_path}/results.json
    {process_path}/guideline_batch/                   temporary: the guideline job's
                                                      Gemini batch input and output
"""

import json
import os
from collections.abc import Iterator
from functools import lru_cache

from google.api_core.exceptions import NotFound
from google.cloud import storage

# --- Generic helpers ---------------------------------------------------------


def split_gcs_path(gcs_path: str) -> tuple[str, str]:
    """Split "gs://bucket/path/to/blob" (or "bucket/path/to/blob") into
    (bucket_name, blob_name)."""

    path = gcs_path.removeprefix("gs://")
    bucket_name, _, blob_name = path.partition("/")

    if not bucket_name or not blob_name:
        raise ValueError(
            f"Invalid Google Cloud Storage path: {gcs_path!r}. "
            'Expected "gs://bucket/path/to/file" or "bucket/path/to/file".'
        )

    return bucket_name, blob_name


@lru_cache(maxsize=None)
def storage_client() -> storage.Client:
    return storage.Client(project=os.getenv("GOOGLE_CLOUD_PROJECT"))


def _blob(gcs_path: str) -> storage.Blob:
    bucket_name, blob_name = split_gcs_path(gcs_path)
    return storage_client().bucket(bucket_name).blob(blob_name)


def download_bytes(gcs_path: str) -> bytes:
    return _blob(gcs_path).download_as_bytes()


def download_text(gcs_path: str) -> str:
    return _blob(gcs_path).download_as_text()


def download_json(gcs_path: str) -> object:
    return json.loads(_blob(gcs_path).download_as_bytes())


def upload_json(gcs_path: str, data: object) -> None:
    _blob(gcs_path).upload_from_string(
        json.dumps(data, ensure_ascii=False),
        content_type="application/json",
    )


def upload_text(gcs_path: str, text: str, content_type: str = "text/plain") -> None:
    _blob(gcs_path).upload_from_string(text.encode("utf-8"), content_type=content_type)


def list_blobs(prefix_path: str, suffix: str = "") -> list[storage.Blob]:
    """The blobs under a folder whose name ends with `suffix`, in any subfolder.
    The prefix keeps its trailing slash so only that folder is listed."""

    bucket_name, prefix = split_gcs_path(prefix_path)

    return [
        blob
        for blob in storage_client().list_blobs(bucket_name, prefix=prefix)
        if blob.name.endswith(suffix)
    ]


def list_json(prefix_path: str) -> list[storage.Blob]:
    """The `.json` blobs under a folder. The prefix keeps its trailing slash so
    only that folder is listed."""

    bucket_name, prefix = split_gcs_path(prefix_path)

    return [
        blob
        for blob in storage_client().list_blobs(bucket_name, prefix=prefix)
        if blob.name.endswith(".json")
    ]


def iter_json(prefix_path: str) -> Iterator[object]:
    """Stream the `.json` objects under a folder, one download at a time."""

    for blob in list_json(prefix_path):
        yield json.loads(blob.download_as_bytes())


def delete_blob(gcs_path: str) -> bool:
    """Delete one object; returns False (without failing) if it did not exist."""

    try:
        _blob(gcs_path).delete()
    except NotFound:
        return False

    return True


def delete_prefix(prefix_path: str) -> int:
    """Delete every object under a folder (the prefix keeps its trailing slash
    so only that folder is affected). Returns how many were deleted."""

    bucket_name, prefix = split_gcs_path(prefix_path)
    bucket = storage_client().bucket(bucket_name)

    blobs = list(bucket.list_blobs(prefix=prefix))
    bucket.delete_blobs(blobs, on_error=lambda blob: None)  # already gone: fine

    return len(blobs)


# --- Process folder layout ---------------------------------------------------


def normalize_process_path(process_path: str) -> str:
    return process_path.rstrip("/")


def spreadsheet_path(process_path: str) -> str:
    return f"{process_path}/applicants.xls"


def job_description_path(process_path: str) -> str:
    return f"{process_path}/job_description.txt"


def enriched_data_prefix(process_path: str) -> str:
    return f"{process_path}/enriched_data/"


def scores_prefix(process_path: str) -> str:
    return f"{process_path}/scores/"


def job_profile_path(process_path: str) -> str:
    return f"{enriched_data_prefix(process_path)}job_profile.json"


def cvs_prefix(process_path: str) -> str:
    return f"{enriched_data_prefix(process_path)}cvs/"


def cv_path(process_path: str, cv_id: int) -> str:
    return f"{cvs_prefix(process_path)}{cv_id}.json"


def ranking_path(process_path: str, system: str) -> str:
    return f"{scores_prefix(process_path)}{system}.json"


def results_path(process_path: str) -> str:
    return f"{process_path}/results.json"


def guideline_batch_prefix(process_path: str) -> str:
    """Temporary folder of the guideline job's Gemini batch: its JSONL input and
    the output Vertex AI writes. The job deletes it when it ends."""
    return f"{process_path}/guideline_batch/"


def clear_outputs(process_path: str) -> int:
    """Remove everything a previous run produced for this process, keeping the
    two inputs. The stages iterate whole folders, so applicants left over from
    an earlier spreadsheet would otherwise be scored again. Returns how many
    objects were deleted."""

    deleted = delete_prefix(enriched_data_prefix(process_path))
    deleted += delete_prefix(scores_prefix(process_path))
    deleted += int(delete_blob(results_path(process_path)))
    # Normally already gone: only left behind if a guideline job was killed.
    deleted += delete_prefix(guideline_batch_prefix(process_path))

    return deleted


def iter_cvs(process_path: str) -> Iterator[dict]:
    """Stream the CVs of a process (parsed or enriched, whatever is stored)."""

    yield from iter_json(cvs_prefix(process_path))


def store_ranking(process_path: str, system: str, ranking: dict[int, float]) -> None:
    """Store a scorer's ordered {cv_id: score} as an ordered list of objects, so
    the integer cv_ids and the order survive the JSON round trip."""

    upload_json(
        ranking_path(process_path, system),
        [{"cv_id": cv_id, "score": score} for cv_id, score in ranking.items()],
    )


def load_ranking(process_path: str, system: str) -> dict[int, float]:
    """Inverse of `store_ranking`."""

    return {
        entry["cv_id"]: entry["score"]
        for entry in download_json(ranking_path(process_path, system))
    }
