"""Preprocessing block (Cloud Run Job).

Parses the applicants spreadsheet and the job description text of one selection
process and writes the parsed data to the paths the enrichment block will later
enrich in place.

    reads   {process_path}/applicants.xls
            {process_path}/job_description.txt
    deletes {process_path}/enriched_data/, scores/, results.json  (previous run)
    writes  {process_path}/enriched_data/cvs/<cv_id>.json    (parsed CV)
            {process_path}/enriched_data/job_profile.json    (parsed job profile)

This block starts a run, so it first removes whatever an earlier run of the
same process left in the bucket: the later stages iterate whole folders, and a
relaunch with a different spreadsheet would otherwise score stale applicants.

Each CV is parsed and uploaded one at a time, so memory never holds the whole
batch. All parsing logic lives in the local `parsing` package; this file only
gets the inputs from the bucket and stores the parsed data.
"""

import argparse
import logging

from gcp_workflow import gcs
from parsing.cv_parser import load_cv_spreadsheet, parse_cv
from parsing.job_profile_parser import main as parse_job_profile

log = logging.getLogger("preprocessing")


def run(process_path: str, limit: int | None = None) -> None:

    process_path = gcs.normalize_process_path(process_path)

    deleted = gcs.clear_outputs(process_path)
    if deleted:
        log.info("cleared %d objects from a previous run of %s", deleted, process_path)

    # Job profile: one Gemini call.
    log.info("job profile: parsing %s/job_description.txt", process_path)

    job_profile = parse_job_profile(
        gcs.download_text(gcs.job_description_path(process_path))
    )
    gcs.upload_json(gcs.job_profile_path(process_path), job_profile)

    log.info(
        "job profile: %r, %d required skills -> enriched_data/job_profile.json",
        job_profile["job_title"],
        len(job_profile["required_skills"]),
    )

    # CVs: one Gemini call per applicant (skill extraction), uploaded as parsed.
    log.info("cvs: parsing %s/applicants.xls", process_path)

    df, banner = load_cv_spreadsheet(
        gcs.download_bytes(gcs.spreadsheet_path(process_path))
    )

    if limit is not None:
        df = df.head(limit)
        log.warning(
            "cvs: --limit %d in effect, parsing only the first %d applicants",
            limit,
            len(df),
        )

    count = 0

    for _, row in df.iterrows():

        cv = parse_cv(df, banner, row)
        gcs.upload_json(gcs.cv_path(process_path, cv["id"]), cv)

        count += 1
        if count % 25 == 0:
            log.info("cvs: %d/%d parsed", count, len(df))

    log.info("cvs: %d applicants -> enriched_data/cvs/<cv_id>.json", count)


def main() -> None:

    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--process-path", required=True, help="gs://bucket/applications/<process>"
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="development only: parse just the first N applicants",
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO, format="%(levelname)s %(name)s: %(message)s"
    )

    run(args.process_path, args.limit)


if __name__ == "__main__":
    main()
