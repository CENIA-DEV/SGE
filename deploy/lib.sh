# Shared settings and helpers for the deploy scripts. Sourced, not executed.

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${DEPLOY_DIR}/.." && pwd)"

if [[ ! -f "${DEPLOY_DIR}/config.env" ]]; then
  echo "Missing deploy/config.env (copy deploy/config.env.example and fill it in)." >&2
  exit 1
fi
# shellcheck source=config.env.example
source "${DEPLOY_DIR}/config.env"

# --- Fixed names -------------------------------------------------------------
BACKEND_SERVICE=sge-backend
FRONTEND_SERVICE=sge-frontend
MIGRATE_JOB=sge-migrate
SEED_JOB=sge-seed

BACKEND_SA="sge-backend@${PROJECT}.iam.gserviceaccount.com"
FRONTEND_SA="sge-frontend@${PROJECT}.iam.gserviceaccount.com"

SECRET_DATABASE_URL=sge-database-url
SECRET_AUTH=sge-auth-secret
SECRET_SMTP_PASSWORD=sge-smtp-password
SECRET_SEED_ADMIN_PASSWORD=sge-seed-admin-password
SECRET_SEED_EVALUATOR_PASSWORD=sge-seed-evaluator-password

SQL_CONNECTION="${PROJECT}:${REGION}:${SQL_INSTANCE}"
IMAGE_BASE="${REGION}-docker.pkg.dev/${PROJECT}/${REPO}"
TAG="${TAG:-$(git -C "${REPO_ROOT}" rev-parse --short HEAD)}"

# Cloud Run service URLs are deterministic, so each service can be configured
# with the other's URL before either one exists.
PROJECT_NUMBER="$(gcloud projects describe "${PROJECT}" --format='value(projectNumber)')"
service_url() {
  echo "https://${1}-${PROJECT_NUMBER}.${REGION}.run.app"
}

# --- Helpers -----------------------------------------------------------------

# Build for Cloud Run (amd64, single manifest) and push.
#   build_and_push <image-name> <context-dir> [extra docker build args...]
build_and_push() {
  local image="${IMAGE_BASE}/$1:${TAG}"
  echo "==> Building ${image}"
  docker build --platform linux/amd64 --provenance=false -t "${image}" "${@:3}" "$2"
  docker push "${image}"
}

# Runtime configuration shared by the backend service and its jobs (migrate,
# seed): same image, same env, same secrets, same Cloud SQL connection.
# Fills the BACKEND_RUNTIME_FLAGS array; the env file is removed on exit.
backend_runtime_flags() {
  BACKEND_ENV_FILE="$(mktemp)"
  trap 'rm -f "${BACKEND_ENV_FILE}"' EXIT

  cat >"${BACKEND_ENV_FILE}" <<EOF
ENVIRONMENT: "development"
FRONTEND_URL: "$(service_url "${FRONTEND_SERVICE}")"
COOKIE_SECURE: "true"
COOKIE_SAMESITE: "lax"
GOOGLE_CLOUD_PROJECT: "${PROJECT}"
GOOGLE_CLOUD_LOCATION: "${REGION}"
GOOGLE_GENAI_USE_VERTEXAI: "True"
GCS_BUCKET: "${BUCKET}"
GEMINI_MODEL: "${GEMINI_MODEL}"
WORKFLOWS_NAME: "${WORKFLOW_NAME}"
SMTP_HOST: "smtp.gmail.com"
SMTP_PORT: "587"
SMTP_SECURE: "false"
SMTP_USER: "${SMTP_USER}"
SMTP_FROM: "${SMTP_FROM}"
SEED_ADMIN_NAME: "${SEED_ADMIN_NAME}"
SEED_ADMIN_EMAIL: "${SEED_ADMIN_EMAIL}"
SEED_EVALUATOR_NAME: "${SEED_EVALUATOR_NAME}"
SEED_EVALUATOR_EMAIL: "${SEED_EVALUATOR_EMAIL}"
EOF

  BACKEND_RUNTIME_FLAGS=(
    --region "${REGION}"
    --project "${PROJECT}"
    --service-account "${BACKEND_SA}"
    --set-cloudsql-instances "${SQL_CONNECTION}"
    --env-vars-file "${BACKEND_ENV_FILE}"
    --set-secrets "DATABASE_URL=${SECRET_DATABASE_URL}:latest,AUTH_SECRET=${SECRET_AUTH}:latest,INTERNAL_API_TOKEN=${INTERNAL_TOKEN_SECRET}:latest,SMTP_PASSWORD=${SECRET_SMTP_PASSWORD}:latest,SEED_ADMIN_PASSWORD=${SECRET_SEED_ADMIN_PASSWORD}:latest,SEED_EVALUATOR_PASSWORD=${SECRET_SEED_EVALUATOR_PASSWORD}:latest"
  )
}
