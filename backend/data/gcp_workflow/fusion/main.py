"""Fusion score block (Cloud Run Job).

Fuses the three score rankings with Reciprocal Rank Fusion and stores the final
ordered candidate list.

    reads   {process_path}/scores/lexical.json
            {process_path}/scores/semantic.json
            {process_path}/scores/coverage.json
            {process_path}/enriched_data/cvs/<cv_id>.json   (applicant names)
    writes  {process_path}/results.json

All fusion logic lives in the local `scoring.fusion` module; this file loads the
rankings the scorer blocks stored and the applicants' names, and stores the
result.
"""

import argparse
import logging

from gcp_workflow import gcs
from scoring.fusion import full_names_from_cvs
from scoring.fusion import main as fuse

log = logging.getLogger("fusion")


def run(process_path: str) -> None:

    process_path = gcs.normalize_process_path(process_path)

    lexical = gcs.load_ranking(process_path, "lexical")
    semantic = gcs.load_ranking(process_path, "semantic")
    coverage = gcs.load_ranking(process_path, "coverage")

    # The guideline score is not fused: it is an independent score, stored
    # by its own block and read on its own.
    log.info(
        "rankings loaded: lexical=%d semantic=%d coverage=%d applicants",
        len(lexical),
        len(semantic),
        len(coverage),
    )

    full_names = full_names_from_cvs(gcs.iter_cvs(process_path))

    results = fuse(lexical, semantic, coverage, full_names)

    gcs.upload_json(gcs.results_path(process_path), results)

    log.info("fusion: %d candidates ranked -> results.json", len(results))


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
