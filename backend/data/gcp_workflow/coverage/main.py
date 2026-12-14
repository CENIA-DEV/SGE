"""Coverage score block (Cloud Run Job).

Ranks the enriched CVs by how much of the job profile's ESCO skill weight each
one covers.

    reads   {process_path}/enriched_data/**
    writes  {process_path}/scores/coverage.json   ordered [{"cv_id": ..., "score": ...}, ...]

All scoring logic lives in the local `scoring.coverage` module; this file streams
the CVs from the bucket into it and stores its ranking for the fusion block.
"""

import argparse
import logging

from gcp_workflow import gcs
from scoring.coverage import main as coverage_score

log = logging.getLogger("coverage")


def run(process_path: str) -> None:

    process_path = gcs.normalize_process_path(process_path)

    job_profile = gcs.download_json(gcs.job_profile_path(process_path))

    ranking = coverage_score(job_profile, gcs.iter_cvs(process_path))

    gcs.store_ranking(process_path, "coverage", ranking)

    log.info("coverage: %d applicants scored -> scores/coverage.json", len(ranking))


def main() -> None:

    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--process-path", required=True, help="gs://bucket/applications/<process>"
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO, format="%(levelname)s %(name)s: %(message)s"
    )

    run(args.process_path)


if __name__ == "__main__":
    main()
