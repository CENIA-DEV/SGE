#!/usr/bin/env bash
# One-time infrastructure for the SGE web app: APIs, service accounts, IAM,
# Cloud SQL, secrets and the Artifact Registry cleanup policy.
#
# Safe to re-run: every step skips what already exists. Existing secrets are
# never overwritten (rotate them with `gcloud secrets versions add`).
#
#   ./deploy/setup.sh
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

GCLOUD=(--project "${PROJECT}" --quiet)

enable_apis() {
  echo "==> Enabling APIs"
  gcloud services enable run.googleapis.com sqladmin.googleapis.com \
    artifactregistry.googleapis.com secretmanager.googleapis.com \
    workflows.googleapis.com aiplatform.googleapis.com compute.googleapis.com \
    "${GCLOUD[@]}"
  gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet
}

# Keeps the repository from growing on every deploy. Docker images pushed with
# attestations count as several versions each, hence 5 rather than 3.
artifact_cleanup_policy() {
  echo "==> Artifact Registry cleanup policy on ${REPO}"
  gcloud artifacts repositories set-cleanup-policies "${REPO}" \
    --location "${REGION}" --policy "${DEPLOY_DIR}/ar-cleanup-policy.json" \
    --no-dry-run "${GCLOUD[@]}"
}

create_service_account() {
  local email="$1" name="${1%%@*}"
  if ! gcloud iam service-accounts describe "${email}" "${GCLOUD[@]}" >/dev/null 2>&1; then
    echo "==> Creating service account ${name}"
    gcloud iam service-accounts create "${name}" "${GCLOUD[@]}"
  fi
}

grant_backend_roles() {
  echo "==> Granting roles to ${BACKEND_SA}"
  local role
  for role in roles/cloudsql.client roles/aiplatform.user roles/workflows.invoker; do
    gcloud projects add-iam-policy-binding "${PROJECT}" --condition=None \
      --member "serviceAccount:${BACKEND_SA}" --role "${role}" "${GCLOUD[@]}" >/dev/null
  done
  gcloud storage buckets add-iam-policy-binding "gs://${BUCKET}" \
    --member "serviceAccount:${BACKEND_SA}" --role roles/storage.objectAdmin \
    "${GCLOUD[@]}" >/dev/null
}

create_sql_instance() {
  if gcloud sql instances describe "${SQL_INSTANCE}" "${GCLOUD[@]}" >/dev/null 2>&1; then
    return
  fi
  # Public IP without authorized networks: only the Cloud SQL connector built
  # into Cloud Run (IAM-checked) can reach it, so no VPC is needed.
  echo "==> Creating Cloud SQL instance ${SQL_INSTANCE} (takes several minutes)"
  gcloud sql instances create "${SQL_INSTANCE}" \
    --database-version POSTGRES_16 --edition enterprise --tier "${SQL_TIER}" \
    --region "${REGION}" --availability-type zonal \
    --storage-type HDD --storage-size 10 \
    --backup-start-time 06:00 --deletion-protection "${GCLOUD[@]}"
  gcloud sql databases create "${DB_NAME}" --instance "${SQL_INSTANCE}" "${GCLOUD[@]}"
}

secret_exists() {
  gcloud secrets describe "$1" "${GCLOUD[@]}" >/dev/null 2>&1
}

create_secret() {
  printf '%s' "$2" | gcloud secrets create "$1" --data-file=- "${GCLOUD[@]}"
}

prompt_secret() {
  local name="$1" label="$2" value
  secret_exists "${name}" && return
  read -rsp "${label}: " value
  echo
  [[ -n "${value}" ]] || { echo "${label} cannot be empty." >&2; exit 1; }
  create_secret "${name}" "${value}"
}

# The DB password only ever lives in the DATABASE_URL secret.
create_database_url_secret() {
  secret_exists "${SECRET_DATABASE_URL}" && return
  local password
  password="$(openssl rand -hex 24)"
  if gcloud sql users list --instance "${SQL_INSTANCE}" "${GCLOUD[@]}" \
    --format='value(name)' | grep -qx "${DB_USER}"; then
    gcloud sql users set-password "${DB_USER}" --instance "${SQL_INSTANCE}" \
      --password "${password}" "${GCLOUD[@]}"
  else
    gcloud sql users create "${DB_USER}" --instance "${SQL_INSTANCE}" \
      --password "${password}" "${GCLOUD[@]}"
  fi
  create_secret "${SECRET_DATABASE_URL}" \
    "postgresql+asyncpg://${DB_USER}:${password}@/${DB_NAME}?host=/cloudsql/${SQL_CONNECTION}"
}

create_secrets() {
  echo "==> Secrets"
  create_database_url_secret
  secret_exists "${SECRET_AUTH}" || create_secret "${SECRET_AUTH}" "$(openssl rand -hex 32)"
  # Normally already created with the evaluation pipeline (notify function).
  secret_exists "${INTERNAL_TOKEN_SECRET}" ||
    create_secret "${INTERNAL_TOKEN_SECRET}" "$(openssl rand -hex 32)"
  prompt_secret "${SECRET_SMTP_PASSWORD}" "App password of ${SMTP_USER}"
  prompt_secret "${SECRET_SEED_ADMIN_PASSWORD}" "Password for ${SEED_ADMIN_EMAIL}"
  prompt_secret "${SECRET_SEED_EVALUATOR_PASSWORD}" "Password for ${SEED_EVALUATOR_EMAIL}"

  local name
  for name in "${SECRET_DATABASE_URL}" "${SECRET_AUTH}" "${INTERNAL_TOKEN_SECRET}" \
    "${SECRET_SMTP_PASSWORD}" "${SECRET_SEED_ADMIN_PASSWORD}" "${SECRET_SEED_EVALUATOR_PASSWORD}"; do
    gcloud secrets add-iam-policy-binding "${name}" \
      --member "serviceAccount:${BACKEND_SA}" --role roles/secretmanager.secretAccessor \
      "${GCLOUD[@]}" >/dev/null
  done
}

enable_apis
artifact_cleanup_policy
create_service_account "${BACKEND_SA}"
create_service_account "${FRONTEND_SA}"
grant_backend_roles
create_sql_instance
create_secrets
echo "done: infrastructure ready. Next: ./deploy/deploy.sh"
