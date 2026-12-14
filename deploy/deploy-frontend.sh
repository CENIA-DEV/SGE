#!/usr/bin/env bash
# Build the frontend image and deploy the frontend service.
#
# The browser only talks to the frontend URL: Next.js proxies /api/v1/* to the
# backend (see frontend/next.config.ts), so the auth cookie is first-party.
# Both URLs are baked in at build time, which is why the image is built per
# environment.
#
#   ./deploy/deploy-frontend.sh           # TAG defaults to the short git SHA
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

IMAGE="${IMAGE_BASE}/${FRONTEND_SERVICE}:${TAG}"
FRONTEND_URL="$(service_url "${FRONTEND_SERVICE}")"
BACKEND_URL="$(service_url "${BACKEND_SERVICE}")"

build_and_push "${FRONTEND_SERVICE}" "${REPO_ROOT}/frontend" --target runner \
  --build-arg "NEXT_PUBLIC_BACKEND_URL=${FRONTEND_URL}" \
  --build-arg "BACKEND_INTERNAL_URL=${BACKEND_URL}"

echo "==> Deploying service ${FRONTEND_SERVICE}"
gcloud run deploy "${FRONTEND_SERVICE}" --image "${IMAGE}" \
  --region "${REGION}" --project "${PROJECT}" \
  --service-account "${FRONTEND_SA}" \
  --port 3000 --cpu 1 --memory 512Mi --min-instances 0 --max-instances 2 \
  --timeout 300 --allow-unauthenticated \
  --set-env-vars "BACKEND_INTERNAL_URL=${BACKEND_URL}"

echo "done: ${FRONTEND_SERVICE} running ${IMAGE} at ${FRONTEND_URL}"
