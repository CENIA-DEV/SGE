"""Enrichment block (Cloud Run Job).

Enriches the parsed CVs and job profile of one selection process against the
ESCO graph in Neo4j, rewriting each file in place with an `enriched_data` key.

    reads   {process_path}/enriched_data/cvs/<cv_id>.json    (parsed, from preprocessing)
            {process_path}/enriched_data/job_profile.json
    writes  the same paths, enriched

Neo4j runs on a Compute Engine VM and is reached over its internal IP through
the job's VPC egress (see gcp_workflow/README.md). Connectivity is verified
before any work starts, so an unreachable database fails the job immediately
instead of after minutes of ESCO searches.

Each CV is downloaded, enriched and uploaded before the next one is fetched, so
memory never holds more than one CV. All enrichment logic lives in the local
`knowledge_graph` package; this file only moves data between it and the bucket.
"""

import argparse
import logging

from gcp_workflow import gcs
from knowledge_graph.client import client_from_env
from knowledge_graph.enrichment import enrich_cv, enrich_job_profile

log = logging.getLogger("enrichment")


def run(process_path: str) -> None:

    process_path = gcs.normalize_process_path(process_path)

    client = client_from_env()

    try:
        # Fail fast: no ESCO work and no file touched if the VM is unreachable.
        try:
            client.verify_connectivity()

        except Exception as exc:
            raise RuntimeError(
                "Cannot reach Neo4j. On Cloud Run the job needs VPC egress to the "
                "VM's subnet and a firewall rule allowing tcp:7687 from it "
                "(see gcp_workflow/README.md)."
            ) from exc

        log.info("connected to Neo4j")

        # Overwriting these objects while iterating the listing is safe: the
        # enrichment changes their content, never their names.
        blobs = gcs.list_json(gcs.cvs_prefix(process_path))
        log.info("cvs: %d applicants to enrich", len(blobs))

        for index, blob in enumerate(blobs, start=1):

            cv = gcs.download_json(f"{blob.bucket.name}/{blob.name}")
            log.info("cvs: enriching %s (%d/%d)", cv["id"], index, len(blobs))

            gcs.upload_json(gcs.cv_path(process_path, cv["id"]), enrich_cv(client, cv))

        job_profile = gcs.download_json(gcs.job_profile_path(process_path))
        gcs.upload_json(
            gcs.job_profile_path(process_path), enrich_job_profile(client, job_profile)
        )

        log.info(
            "done: enriched_data/cvs/<cv_id>.json and enriched_data/job_profile.json rewritten in place"
        )

    finally:
        client.close()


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
