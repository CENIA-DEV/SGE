#!/usr/bin/env bash
# Build the backend image, apply migrations and deploy the backend service.
#
#   1. build + push   <REGION>-docker.pkg.dev/<PROJECT>/<REPO>/sge-backend:<TAG>
#   2. deploy the sge-migrate and sge-seed Cloud Run Jobs with that image
#   3. run sge-migrate (alembic upgrade head) and wait for it
#   4. deploy the sge-backend Cloud Run service
#   5. point the pipeline's notify function at the backend URL
#
#   ./deploy/deploy-backend.sh            # TAG defaults to the short git SHA
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

IMAGE="${IMAGE_BASE}/${BACKEND_SERVICE}:${TAG}"
BACKEND_URL="$(service_url "${BACKEND_SERVICE}")"

build_and_push "${BACKEND_SERVICE}" "${REPO_ROOT}/backend"
backend_runtime_flags

echo "==> Deploying jobs ${MIGRATE_JOB} and ${SEED_JOB}"
JOB_FLAGS=(--image "${IMAGE}" --command uv --max-retries 0 --task-timeout 10m)
gcloud run jobs deploy "${MIGRATE_JOB}" "${JOB_FLAGS[@]}" \
  --args run,alembic,upgrade,head "${BACKEND_RUNTIME_FLAGS[@]}"
gcloud run jobs deploy "${SEED_JOB}" "${JOB_FLAGS[@]}" \
  --args run,python,-m,app.seed "${BACKEND_RUNTIME_FLAGS[@]}"

echo "==> Applying migrations"
gcloud run jobs execute "${MIGRATE_JOB}" --wait --region "${REGION}" --project "${PROJECT}"

echo "==> Deploying service ${BACKEND_SERVICE}"
gcloud run deploy "${BACKEND_SERVICE}" --image "${IMAGE}" \
  --port 8080 --cpu 1 --memory 1Gi --min-instances 0 --max-instances 2 \
  --timeout 300 --allow-unauthenticated "${BACKEND_RUNTIME_FLAGS[@]}"

echo "==> Pointing ${NOTIFY_SERVICE} at ${BACKEND_URL}"
gcloud run services update "${NOTIFY_SERVICE}" \
  --update-env-vars "BACKEND_URL=${BACKEND_URL}" \
  --region "${REGION}" --project "${PROJECT}"

echo "done: ${BACKEND_SERVICE} running ${IMAGE} at ${BACKEND_URL}"
