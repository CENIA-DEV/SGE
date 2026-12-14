"""Semantic score block (Cloud Run Job).

Embedding cosine-similarity ranking of the enriched CVs against the job profile.

    reads   {process_path}/enriched_data/**
    writes  {process_path}/scores/semantic.json   ordered [{"cv_id": ..., "score": ...}, ...]

Runs as a Cloud Run Job rather than a Cloud Function because it needs torch and
the embedding model, which the image bakes in at build time. All scoring logic
lives in the local `scoring.semantic` module; this file streams the CVs from the
bucket into it and stores its ranking for the fusion block.
"""

import argparse
import logging

from gcp_workflow import gcs
from scoring.semantic import main as semantic_score

log = logging.getLogger("semantic")


def run(process_path: str) -> None:

    process_path = gcs.normalize_process_path(process_path)

    job_profile = gcs.download_json(gcs.job_profile_path(process_path))

    ranking = semantic_score(job_profile, gcs.iter_cvs(process_path))

    gcs.store_ranking(process_path, "semantic", ranking)

    log.info("semantic: %d applicants scored -> scores/semantic.json", len(ranking))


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
