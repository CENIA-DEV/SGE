# Deploying the web app to GCP (dev)

Bash + `gcloud` scripts that deploy the SGE web app (frontend, backend,
database) to a Google Cloud project (`PROJECT` in `config.env`). They are meant to be run by hand
and to be reusable as-is from a simple CI/CD pipeline later.

The evaluation pipeline (Cloud Run Jobs, Workflows, notify function, Neo4j VM)
is deployed separately from [`backend/data/gcp_workflow`](../backend/data/gcp_workflow/README.md);
these scripts only connect the app to it.

## Architecture

```
Browser ──HTTPS──▶ Cloud Run  sge-frontend   (Next.js, public, 0–2 instances)
                     │  proxies /api/v1/* (same origin → first-party auth cookie)
                     ▼
                  Cloud Run  sge-backend    (FastAPI, public, 0–2 instances)
                     ├─ Cloud SQL connector ─▶ Cloud SQL Postgres 16 (db-f1-micro)
                     ├─▶ Cloud Storage bucket (applicant files, guidelines, results)
                     ├─▶ Vertex AI Gemini   (guideline drafts, explanations)
                     ├─▶ Workflows evaluation-pipeline ─▶ Jobs ─▶ notify function ─┐
                     ├─▶ smtp.gmail.com:587 (Google Workspace account)             │
                     ◀───────────────── POST /api/v1/internal/... ─────────────────┘

Cloud Run Jobs  sge-migrate (alembic upgrade head), sge-seed (app.seed) — backend image
Secret Manager  DATABASE_URL, AUTH_SECRET, INTERNAL_API_TOKEN, SMTP and seed passwords
Artifact Registry  <REPO>/sge-backend, <REPO>/sge-frontend (tag = short git SHA)
```

Why the frontend proxies the API: the backend sets the `sge_auth` cookie and
the Next.js server reads it too (`proxy.ts`, `getCurrentUser()`). Two
`*.run.app` URLs are different sites, so the browser must only ever see the
frontend origin. The proxy target is `BACKEND_INTERNAL_URL`, baked at build
time (`frontend/next.config.ts`).

Cloud Run URLs are deterministic (`https://<service>-<project-number>.<region>.run.app`),
so the scripts compute both URLs before anything is deployed.

## Files

| File | Purpose |
| --- | --- |
| `config.env.example` | Settings of the environment; copy to `config.env` (gitignored) |
| `lib.sh` | Shared names, URLs and helpers, sourced by every script |
| `setup.sh` | One-time infrastructure (re-runnable) |
| `deploy.sh` | `deploy-backend.sh` then `deploy-frontend.sh` |
| `deploy-backend.sh` | Build/push, migrate/seed jobs, run migrations, deploy service, point notify at it |
| `deploy-frontend.sh` | Build/push with both URLs baked in, deploy service |
| `seed.sh` | Run the seed job (admin + evaluator users, sample guidelines) |
| `env-up.sh` / `env-down.sh` | Start / stop Cloud SQL and the Neo4j VM |
| `ar-cleanup-policy.json` | Artifact Registry cleanup policy applied by `setup.sh` |

## Prerequisites

- `gcloud` logged in (`gcloud auth login`) with Owner (or equivalent) on the project.
- Docker running locally (images are built locally for `linux/amd64`).
- `openssl` (generates the DB password and auth secret).
- A Google Workspace account to send email from (e.g. `no-reply@example.com`)
  with 2-Step Verification on and an
  [app password](https://myaccount.google.com/apppasswords) for it.

## First deploy

```bash
cp deploy/config.env.example deploy/config.env   # fill in the <...> placeholders
./deploy/setup.sh     # ~10 min (Cloud SQL creation); asks for the SMTP app
                      # password and the two seed user passwords
./deploy/deploy.sh    # build + migrate + deploy backend and frontend
./deploy/seed.sh      # create the seed admin and evaluator users
```

The app is then at `https://sge-frontend-<project-number>.<region>.run.app`
(printed at the end of `deploy.sh`).

## Day to day

```bash
./deploy/deploy.sh             # redeploy everything at the current commit
./deploy/deploy-backend.sh     # only the backend (always runs migrations first)
./deploy/deploy-frontend.sh    # only the frontend
TAG=<sha> ./deploy/deploy.sh   # images are tagged with the short git SHA
```

Deploy from a clean checkout of the commit you want: the tag is the commit,
but the image is built from the working tree.

**Rollback:** redeploy an older revision with
`gcloud run services update-traffic <service> --to-revisions <revision>=100`.
Migrations are not rolled back automatically.

### Saving costs outside QA hours

Cloud SQL and the Neo4j VM are the only resources that do not scale to zero.

```bash
./deploy/env-down.sh   # stop both (refuses while an evaluation is running)
./deploy/env-up.sh     # start both (Cloud SQL takes a minute or two)
```

While the environment is down the app answers errors on anything that needs
the database, and evaluations cannot run.

## Configuration reference

The backend service and both jobs share the same configuration (`backend_runtime_flags`
in `lib.sh`):

| Variable | Source |
| --- | --- |
| `DATABASE_URL` | secret `sge-database-url` (`postgresql+asyncpg://…@/sge?host=/cloudsql/<connection>`) |
| `AUTH_SECRET` | secret `sge-auth-secret` (generated) |
| `INTERNAL_API_TOKEN` | secret `internal-api-token` (shared with the notify function) |
| `SMTP_PASSWORD` | secret `sge-smtp-password` (asked by `setup.sh`) |
| `SEED_ADMIN_PASSWORD`, `SEED_EVALUATOR_PASSWORD` | secrets `sge-seed-*-password` (asked by `setup.sh`) |
| `FRONTEND_URL` | frontend service URL (links in emails) |
| `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax` | fixed |
| `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `GCS_BUCKET`, `GEMINI_MODEL`, `WORKFLOWS_NAME` | `config.env` |
| `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false` (STARTTLS), `SMTP_USER`, `SMTP_FROM` | fixed / `config.env` |
| `SEED_*_NAME`, `SEED_*_EMAIL` | `config.env` |

To change a secret: `printf '%s' '<value>' | gcloud secrets versions add <secret> --data-file=-`,
then redeploy the backend so it picks up `latest`.

Service accounts (created by `setup.sh`):

- `sge-backend`: Cloud SQL client, Vertex AI user, Workflows invoker,
  object admin on the bucket, accessor on its secrets.
- `sge-frontend`: no roles (avoids running as the default compute account).

## Known limits

- **Uploads above 32 MB fail.** Cloud Run caps HTTP/1 request bodies at
  32 MiB, below the app's 50 MB spreadsheet limit.
- **Both services are public.** The backend has to be: the notify function
  and the frontend proxy call it without an identity token. Access is still
  enforced by the app (session cookie; `X-Internal-Token` on the internal
  callback).
- **The first request after idle is slow** (cold start of both services,
  a few seconds). Set `--min-instances 1` if that becomes a problem (billed 24/7).
- **The Artifact Registry cleanup policy** keeps the 5 most recent versions of
  each image and deletes older ones after 7 days. It applies to the whole
  repository, pipeline images included.
