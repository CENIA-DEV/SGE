#!/usr/bin/env bash
# Stop the Cloud SQL instance and the Neo4j VM to save costs outside QA hours.
# Storage (DB data, VM disk) is kept and still billed; compute is not.
#
# Refuses while any workflow execution is running: evaluations can last 10+
# hours, need the Neo4j VM, and end by calling the backend, which needs the DB.
#
#   ./deploy/env-down.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

for workflow in $(gcloud workflows list --location "${REGION}" --project "${PROJECT}" \
  --format='value(name.basename())'); do
  active="$(gcloud workflows executions list "${workflow}" --location "${REGION}" \
    --project "${PROJECT}" --filter='state=ACTIVE' --limit 1 --format='value(name)')"
  if [[ -n "${active}" ]]; then
    echo "Not stopping: workflow '${workflow}' has a running execution (${active##*/})." >&2
    exit 1
  fi
done

echo "==> Stopping Neo4j VM ${NEO4J_VM}"
gcloud compute instances stop "${NEO4J_VM}" --zone "${NEO4J_VM_ZONE}" --project "${PROJECT}"

echo "==> Stopping Cloud SQL ${SQL_INSTANCE}"
gcloud sql instances patch "${SQL_INSTANCE}" --activation-policy NEVER \
  --project "${PROJECT}" --quiet

echo "done: environment down (start it again with ./deploy/env-up.sh)"
