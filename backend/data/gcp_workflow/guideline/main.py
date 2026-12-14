"""Guideline score block (Cloud Run Job).

Curricular evaluation of each applicant's CV against the process guideline,
with Gemini. The guideline score is independent: fusion does not use it.

    reads   {guideline_path}   (the guideline JSON, a gs:// URL the backend sends)
            {process_path}/enriched_data/cvs/<cv_id>.json
    writes  {process_path}/scores/guideline.json
            [{"cv_id", "score", "evaluation", "error"}, ...]
    temp    {process_path}/guideline_batch/   (deleted when the job ends)

All applicants are evaluated in one Vertex AI batch job instead of one Gemini
call per CV: Vertex AI runs the requests in parallel, at batch pricing and on
the batch quota, so concurrent workflow runs do not compete for the online
rate limit.

    1. write one request per CV to guideline_batch/input.jsonl
    2. create the batch job on that file
    3. poll it until it reaches a final state (or BATCH_MAX_WAIT_SECONDS)
    4. read every output line and match it to its CV by the `cv_id` label
    5. store scores/guideline.json, evaluated applicants first by score
    6. delete guideline_batch/, whether the job succeeded or failed

Each request uses the prompt, response schema and parsed CV of the local
`scoring.guideline` module, so a CV is evaluated exactly as there. An applicant
whose request failed, whose answer is unreadable or that has no output line
gets `score` and `evaluation` null and the reason in `error`. The job fails
(raising GuidelineScoringError) if the batch job fails, is cancelled, expires
or exceeds the wait limit, or if no applicant could be evaluated.
"""

import argparse
import json
import logging
import os
import time

from gcp_workflow import gcs
from google.genai import _transformers, types
from pydantic import ValidationError
from scoring.guideline import (
    DEFAULT_GEMINI_MODEL,
    EVALUATION_PROMPT,
    CVEvaluationResponse,
    GuidelineScoringError,
    ProcessGuideline,
    get_genai_client,
    parsed_cv,
    rank_entries,
)

log = logging.getLogger("guideline")

# How often the batch job is checked, and how long it may take overall. The
# limit stays below the Cloud Run job's 24h task timeout, so a stuck batch is
# cancelled and reported instead of the job being killed mid-poll.
POLL_INTERVAL_SECONDS = 60
BATCH_MAX_WAIT_SECONDS = 23 * 3600

FINAL_STATES = {
    types.JobState.JOB_STATE_SUCCEEDED,
    types.JobState.JOB_STATE_PARTIALLY_SUCCEEDED,
    types.JobState.JOB_STATE_FAILED,
    types.JobState.JOB_STATE_CANCELLED,
    types.JobState.JOB_STATE_EXPIRED,
}
# Prefix of the cv_id label value, so it never looks like a number.
CV_LABEL_PREFIX = "cv-"

USABLE_STATES = {
    types.JobState.JOB_STATE_SUCCEEDED,
    types.JobState.JOB_STATE_PARTIALLY_SUCCEEDED,
}


# --- 1. Requests -------------------------------------------------------------


def response_schema() -> dict:
    """CVEvaluationResponse as the REST schema Vertex AI expects in a request
    line (camelCase keys), converted by the SDK as for an online call.

    `_transformers.t_schema` is private SDK API: it is the same conversion an
    online `generate_content` call applies to a pydantic `response_schema`,
    and the SDK exposes no public way to get the REST form a batch line needs.
    Because a change in it would break every evaluation, google-genai is
    pinned in this block's requirements.txt to the version this was tested
    with; re-check this function when bumping it."""

    schema = _transformers.t_schema(get_genai_client(), CVEvaluationResponse)

    return schema.model_dump(mode="json", exclude_none=True, by_alias=True)


def build_request(cv: dict, guideline: ProcessGuideline, schema: dict) -> dict:
    """One JSONL line: the same prompt and settings as an online evaluation of
    this CV, labelled with its id so the answer can be matched back."""

    prompt = EVALUATION_PROMPT.format(
        guideline=guideline.model_dump_json(indent=2),
        cv=json.dumps(parsed_cv(cv), ensure_ascii=False, indent=2),
    )

    return {
        "request": {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "responseSchema": schema,
                "temperature": 0.0,
            },
            # Not the bare id: the batch input reader turns a numeric-looking
            # string into a number, which a label (string -> string) rejects.
            "labels": {"cv_id": f"{CV_LABEL_PREFIX}{cv['id']}"},
        }
    }


# --- 2-3. Batch job ----------------------------------------------------------


def wait_for(job_name: str) -> types.BatchJob:
    """Poll the batch job until a final state. Past BATCH_MAX_WAIT_SECONDS it is
    cancelled and GuidelineScoringError is raised."""

    client = get_genai_client()
    deadline = time.monotonic() + BATCH_MAX_WAIT_SECONDS

    while True:

        job = client.batches.get(name=job_name)

        if job.state in FINAL_STATES:
            return job

        if time.monotonic() >= deadline:
            client.batches.cancel(name=job_name)
            raise GuidelineScoringError(
                f"batch job {job_name} still {job.state.name} after "
                f"{BATCH_MAX_WAIT_SECONDS}s; cancelled"
            )

        log.info("guideline: batch job %s %s", job_name, job.state.name)
        time.sleep(POLL_INTERVAL_SECONDS)


# --- 4-5. Results ------------------------------------------------------------


def parse_line(line: dict) -> tuple[int, dict | None, str | None]:
    """(cv_id, evaluation, error) of one output line; exactly one of
    evaluation / error is set."""

    cv_id = int(str(line["request"]["labels"]["cv_id"]).removeprefix(CV_LABEL_PREFIX))

    if line.get("status"):
        return cv_id, None, f"batch request failed: {line['status']}"

    candidates = (line.get("response") or {}).get("candidates") or [{}]

    try:
        parts = candidates[0]["content"]["parts"]
        text = "".join(part.get("text", "") for part in parts)
        evaluation = CVEvaluationResponse.model_validate_json(text)

    except (KeyError, TypeError, ValidationError, ValueError) as exc:
        return (
            cv_id,
            None,
            f"no valid evaluation (finish_reason={candidates[0].get('finishReason')}): "
            f"{type(exc).__name__}: {exc}",
        )

    return cv_id, evaluation.model_dump(), None


def read_results(output_prefix: str) -> dict[int, tuple[dict | None, str | None]]:
    """{cv_id: (evaluation, error)} from every output JSONL file of the job.

    A line that is not valid JSON or carries no usable cv_id label is logged
    and skipped, so it never discards the other applicants' evaluations; the
    applicant it belonged to cannot be identified, so it simply has no result
    and ends up with "no output line" in `rank_entries`. The warning names the
    file and line number only: the line itself holds CV text."""

    results = {}

    for blob in gcs.list_blobs(output_prefix, suffix=".jsonl"):
        for number, raw_line in enumerate(blob.download_as_text().splitlines(), 1):
            if not raw_line.strip():
                continue
            try:
                cv_id, evaluation, error = parse_line(json.loads(raw_line))
            except (ValueError, KeyError, TypeError, AttributeError) as exc:
                log.warning(
                    "guideline: skipping unreadable output line %d of %s: %s",
                    number,
                    blob.name,
                    type(exc).__name__,
                )
                continue
            results[cv_id] = (evaluation, error)

    return results


# --- Job ---------------------------------------------------------------------


def run(process_path: str, guideline_path: str) -> None:

    process_path = gcs.normalize_process_path(process_path)
    batch_prefix = gcs.guideline_batch_prefix(process_path)
    input_path = f"{batch_prefix}input.jsonl"
    output_prefix = f"{batch_prefix}output/"

    guideline = ProcessGuideline.model_validate(gcs.download_json(guideline_path))

    try:
        # 1. One request per CV, streamed from the bucket.
        schema = response_schema()
        cv_ids = []
        lines = []
        for cv in gcs.iter_cvs(process_path):
            cv_ids.append(cv["id"])
            request = build_request(cv, guideline, schema)
            lines.append(json.dumps(request, ensure_ascii=False))

        if not cv_ids:
            raise GuidelineScoringError(f"no enriched CVs in {process_path}")

        gcs.upload_text(input_path, "\n".join(lines) + "\n", "application/jsonl")
        log.info("guideline: %d requests -> %s", len(cv_ids), input_path)

        # 2. The batch job.
        job = get_genai_client().batches.create(
            model=os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL),
            src=input_path,
            config=types.CreateBatchJobConfig(
                display_name=f"guideline-{process_path.rsplit('/', 1)[-1]}"[:120],
                dest=output_prefix,
            ),
        )
        log.info("guideline: batch job %s created", job.name)

        # 3. Wait for a final state.
        job = wait_for(job.name)

        if job.state not in USABLE_STATES:
            raise GuidelineScoringError(
                f"batch job {job.name} ended {job.state.name}: {job.error}"
            )

        # 4-5. Results -> scores/guideline.json.
        entries = rank_entries(
            cv_ids,
            read_results(output_prefix),
            missing_error="no output line for this applicant",
        )

        gcs.upload_json(gcs.ranking_path(process_path, "guideline"), entries)

        log.info(
            "guideline: %d applicants scored -> scores/guideline.json", len(entries)
        )

    finally:
        # 6. Always remove the temporary batch folder.
        deleted = gcs.delete_prefix(batch_prefix)
        log.info("guideline: removed %d temporary objects", deleted)


def main() -> None:

    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--process-path", required=True, help="gs://bucket/applications/<process>"
    )
    parser.add_argument(
        "--guideline-path",
        required=True,
        help="gs://bucket/guidelines/<guideline>.json",
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO, format="%(levelname)s %(name)s: %(message)s"
    )

    run(args.process_path, args.guideline_path)


if __name__ == "__main__":
    main()
