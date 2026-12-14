#!/usr/bin/env bash
# Start the parts of the dev environment that do not scale to zero: the Cloud
# SQL instance and the Neo4j VM. Cloud Run services start on demand.
#
#   ./deploy/env-up.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

echo "==> Starting Cloud SQL ${SQL_INSTANCE}"
gcloud sql instances patch "${SQL_INSTANCE}" --activation-policy ALWAYS \
  --project "${PROJECT}" --quiet

echo "==> Starting Neo4j VM ${NEO4J_VM}"
gcloud compute instances start "${NEO4J_VM}" --zone "${NEO4J_VM_ZONE}" --project "${PROJECT}"

echo "done: environment up"
