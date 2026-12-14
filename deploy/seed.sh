#!/usr/bin/env bash
# Create (or reset to their expected role and permissions) the seed admin and
# evaluator users, plus the sample guidelines. Idempotent. Runs the sge-seed
# job deployed by deploy-backend.sh, so deploy the backend first.
#
#   ./deploy/seed.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

gcloud run jobs execute "${SEED_JOB}" --wait --region "${REGION}" --project "${PROJECT}"
