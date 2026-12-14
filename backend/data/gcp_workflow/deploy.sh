#!/usr/bin/env bash
# Build the Cloud Run Job image of each block, push it to Artifact Registry and
# create-or-update the block's Cloud Run Job so it runs that image.
# Deploying the workflow itself stays a documented step in README.md.
#
#   ./deploy.sh              # all blocks
#   ./deploy.sh lexical      # one or more blocks
#
# Image name = job name = block name:
#   <REGION>-docker.pkg.dev/<PROJECT>/<REPO>/<block>:<TAG>   (also tagged :latest)
#
# Overridable through the environment:
#   PROJECT, REGION, REPO, JOBS_SA (required)   TAG (default short git SHA)
#   VPC_NETWORK / SUBNET (default "default")  -> enrichment job VPC egress
#   GEMINI_MODEL (default gemini-2.5-flash)  -> preprocessing and guideline jobs
#   NEO4J_DATABASE_URL / NEO4J_DATABASE_USER / NEO4J_PASSWORD_SECRET
#           (required when deploying enrichment) -> enrichment job. The password
#           is never passed here: NEO4J_PASSWORD_SECRET is the Secret Manager
#           secret name, mounted as NEO4J_DATABASE_PASSWORD in the job.
set -euo pipefail

PROJECT="${PROJECT:?set PROJECT}"
REGION="${REGION:?set REGION}"
REPO="${REPO:?set REPO (Artifact Registry repository)}"
TAG="${TAG:-$(git rev-parse --short HEAD)}"
JOBS_SA="${JOBS_SA:?set JOBS_SA (runtime service account email of the jobs)}"
VPC_NETWORK="${VPC_NETWORK:-default}"
SUBNET="${SUBNET:-default}"
GEMINI_MODEL="${GEMINI_MODEL:-gemini-2.5-flash}"

ALL_BLOCKS=(preprocessing enrichment lexical semantic coverage guideline fusion notify)
BLOCKS=("${@:-${ALL_BLOCKS[@]}}")

# notify is a Cloud Run function, not a job: deployed from source with
# `gcloud run deploy --function`, which creates the service on the first run
# and updates it afterwards (`gcloud functions deploy` cannot see it).
#   BACKEND_URL, TOKEN_SECRET (Secret Manager name holding the shared token),
#   NOTIFY_SA (function identity), WORKFLOW_SA (the only allowed invoker)

deploy_notify() {
  : "${BACKEND_URL:?notify needs BACKEND_URL}"
  : "${TOKEN_SECRET:?notify needs TOKEN_SECRET (Secret Manager secret name)}"
  : "${NOTIFY_SA:?notify needs NOTIFY_SA (service account email)}"
  : "${WORKFLOW_SA:?notify needs WORKFLOW_SA (service account email of the workflow)}"

  echo "==> notify: deploying Cloud Run function 'notify-backend'"
  gcloud run deploy "notify-backend" \
    --source gcp_workflow/notify --function notify --base-image python312 \
    --region "${REGION}" --project "${PROJECT}" \
    --no-allow-unauthenticated \
    --service-account "${NOTIFY_SA}" \
    --set-env-vars "BACKEND_URL=${BACKEND_URL}${BACKEND_COMPLETION_PATH:+,BACKEND_COMPLETION_PATH=${BACKEND_COMPLETION_PATH}}" \
    --set-secrets "INTERNAL_API_TOKEN=${TOKEN_SECRET}:latest"

  gcloud run services add-iam-policy-binding "notify-backend" \
    --region "${REGION}" --project "${PROJECT}" \
    --member "serviceAccount:${WORKFLOW_SA}" --role roles/run.invoker

  echo "==> notify: URL (set it as NOTIFY_FUNCTION_URL when deploying the workflow)"
  gcloud run services describe "notify-backend" --region "${REGION}" --project "${PROJECT}" \
    --format 'value(status.url)'
}

# Flags shared by every job. --max-retries 0: a failed stage is surfaced by the
# workflow instead of re-running a long, paid job automatically.
COMMON_FLAGS=(
  --region "${REGION}"
  --project "${PROJECT}"
  --service-account "${JOBS_SA}"
  --max-retries 0
)
COMMON_ENV="GOOGLE_CLOUD_PROJECT=${PROJECT},GOOGLE_CLOUD_LOCATION=${REGION},GOOGLE_GENAI_USE_VERTEXAI=True"

# Per-block sizing and extras, filled into the JOB_FLAGS array (an array keeps
# every value intact when expanded, whatever characters it holds). gcloud
# accepts a single --set-env-vars per command, so each block lists the common
# vars plus its own.
JOB_FLAGS=()
job_flags() {
  case "$1" in
    preprocessing|guideline)
      JOB_FLAGS=(
        --memory 2Gi --cpu 1 --task-timeout 24h
        --set-env-vars "${COMMON_ENV},GEMINI_MODEL=${GEMINI_MODEL}"
      )
      ;;
    enrichment)
      : "${NEO4J_DATABASE_URL:?enrichment needs NEO4J_DATABASE_URL (bolt://<vm internal ip>:7687)}"
      : "${NEO4J_DATABASE_USER:?enrichment needs NEO4J_DATABASE_USER}"
      : "${NEO4J_PASSWORD_SECRET:?enrichment needs NEO4J_PASSWORD_SECRET (Secret Manager secret name holding the Neo4j password)}"
      JOB_FLAGS=(
        --memory 8Gi --cpu 2 --task-timeout 24h
        # Direct VPC egress so the job reaches the Neo4j VM over its internal IP.
        --network "${VPC_NETWORK}" --subnet "${SUBNET}" --vpc-egress private-ranges-only
        --set-env-vars "${COMMON_ENV},NEO4J_DATABASE_URL=${NEO4J_DATABASE_URL},NEO4J_DATABASE_USER=${NEO4J_DATABASE_USER}"
        # The password comes from Secret Manager, so it never shows up in the
        # job description, the audit logs or the shell history.
        --set-secrets "NEO4J_DATABASE_PASSWORD=${NEO4J_PASSWORD_SECRET}:latest"
      )
      ;;
    lexical|coverage|fusion)
      JOB_FLAGS=(
        --memory 2Gi --cpu 1 --task-timeout 24h
        --set-env-vars "${COMMON_ENV}"
      )
      ;;
    semantic)
      JOB_FLAGS=(
        --memory 8Gi --cpu 2 --task-timeout 24h
        --set-env-vars "${COMMON_ENV}"
      )
      ;;
  esac
}

# The build context is backend/data, so the Dockerfiles can copy the local
# pipeline packages (parsing/, knowledge_graph/, scoring/, utils/).
cd "$(dirname "${BASH_SOURCE[0]}")/.."

for block in "${BLOCKS[@]}"; do

  if [[ "${block}" == notify ]]; then
    deploy_notify
    continue
  fi

  if [[ ! -f "gcp_workflow/${block}/Dockerfile" ]]; then
    echo "unknown block '${block}' (expected one of: ${ALL_BLOCKS[*]})" >&2
    exit 1
  fi

  image="${REGION}-docker.pkg.dev/${PROJECT}/${REPO}/${block}"

  echo "==> ${block}: building ${image}:${TAG}"
  # Cloud Run runs amd64; --platform matters when building on Apple Silicon.
  docker build \
    --platform linux/amd64 \
    -f "gcp_workflow/${block}/Dockerfile" \
    -t "${image}:${TAG}" \
    -t "${image}:latest" \
    .

  echo "==> ${block}: pushing"
  docker push "${image}:${TAG}"
  docker push "${image}:latest"

  echo "==> ${block}: deploying Cloud Run Job '${block}' with ${image}:${TAG}"
  # `jobs deploy` creates the job if it does not exist and updates it otherwise.
  # The job is pinned to the build tag (not :latest), so what runs is exactly
  # what was pushed and rollbacks are a redeploy with an older TAG.
  job_flags "${block}"
  gcloud run jobs deploy "${block}" \
    --image "${image}:${TAG}" \
    "${COMMON_FLAGS[@]}" \
    "${JOB_FLAGS[@]}"
done

echo "done: ${BLOCKS[*]} -> jobs in ${REGION} running ${REGION}-docker.pkg.dev/${PROJECT}/${REPO}/<block>:${TAG}"
