# SGE — Sistema de Gestión de Evaluaciones

Web platform for reviewing, filtering and ranking job applicants in Chilean
public-sector hiring processes (Servicio Civil). An administrator creates a
selection process, uploads the applicants spreadsheet exported from the
applications portal and attaches an evaluation guideline (*pauta*); the system
then runs an AI-assisted curricular evaluation that ranks every applicant and
scores them against the pauta, with a written explanation per applicant.
Evaluators work on the processes shared with them through work groups.

## How it works

1. **Process setup** — an admin or evaluator creates an evaluation process with
   the job profile, uploads the applicants `.xls` export (validated column by
   column before it is accepted) and selects or creates a pauta.
2. **Guideline (pauta) drafting** — a pauta can be written by hand or drafted
   by Gemini from the job description, then edited in the guideline library.
3. **Curricular evaluation** — "Evaluar" starts a Google Cloud Workflows run.
   It parses every CV and the job profile with Gemini, enriches them against
   the [ESCO](https://esco.ec.europa.eu/) occupations/skills graph in Neo4j,
   and scores each applicant in two independent branches:
   - **Ranking**: lexical (BM25), semantic (embedding similarity) and ESCO
     skill coverage scores, fused into one ranking with Reciprocal Rank Fusion.
   - **Pauta score**: Gemini scores each criterion of the pauta and quotes the
     CV as evidence.
4. **Results** — when the run finishes, a callback marks the process as
   completed and emails the reviewer. Users browse the ranking, open each applicant's profile and
   scores, ask for a narrative explanation of a result (generated once by
   Gemini and cached), and export the results to PDF.

## Stack

- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2.0 (async) + asyncpg, Alembic,
  [fastapi-users](https://fastapi-users.github.io/) (cookie transport,
  DB-backed revocable sessions), Pydantic v2
- **Frontend:** Next.js 16 (App Router) + React 19 + TypeScript, Tailwind CSS v4,
  shadcn/ui, styled with the gob.cl government UI kit
- **Database:** PostgreSQL 16
- **AI:** Gemini on Vertex AI (`google-genai`) for pauta drafts, CV parsing,
  pauta scoring and explanations; Hugging Face sentence embeddings for
  semantic scoring and graph search
- **Knowledge graph:** Neo4j loaded with the ESCO taxonomy (Spanish export)
- **Cloud:** Google Cloud Storage (files and results), Cloud Workflows + Cloud
  Run Jobs (evaluation pipeline), Cloud Run + Cloud SQL (web app)
- **Package managers:** [uv](https://docs.astral.sh/uv/) (backend) and pnpm 10
  (frontend, via Corepack) — do not use pip/npm/yarn for the app
- **Local orchestration:** Docker Compose

## Repository layout

```
/
├── backend/
│   ├── app/                    # FastAPI application
│   │   ├── main.py             #   app factory; runs migrations on startup
│   │   ├── db.py               #   all SQLAlchemy models + session/migration helpers
│   │   ├── users.py            #   fastapi-users setup (auth, sessions, current user deps)
│   │   ├── seed.py             #   idempotent admin/evaluator seed
│   │   ├── core/config.py      #   settings from environment variables
│   │   ├── api/routers/        #   feature routers (admin, evaluation_processes,
│   │   │                       #   guidelines, work_groups, account, users_me, health)
│   │   ├── schemas/            #   Pydantic request/response models by feature
│   │   └── services/           #   GCS, Gemini, Workflows, email, access rules, explanations
│   ├── alembic/                # database migrations
│   ├── data/                   # evaluation pipeline (see backend/data/README.md)
│   │   ├── parsing/            #   applicants spreadsheet and job profile parsers
│   │   ├── knowledge_graph/    #   ESCO import into Neo4j + hybrid search enrichment
│   │   ├── scoring/            #   lexical, semantic, coverage, pauta scoring and fusion
│   │   ├── gcp_workflow/       #   one Cloud Run Job per stage + workflow.yaml + notify function
│   │   └── evaluation_workflow.ipynb  # end-to-end local run of the pipeline
│   └── tests/                  # pytest suite
├── frontend/
│   ├── app/
│   │   ├── (admin)/admin/      #   admin area: processes, pautas, evaluators, admins, work groups
│   │   ├── (evaluador)/        #   evaluator area: panel, procesos, pautas, grupo-de-trabajo, perfil
│   │   └── login, onboarding, forgot-password, reset-password, legal pages
│   ├── components/             # feature components; ui/ holds the shadcn primitives
│   ├── lib/api/                # typed client for every backend call
│   └── styles/                 # gob.cl design tokens
├── deploy/                     # gcloud scripts to deploy the web app (see deploy/README.md)
└── docker-compose.yml          # Postgres + migrate + seed + backend + frontend
```

No applicant data is stored in this repository: applicant files and pipeline
outputs live in a Google Cloud Storage bucket.

## Prerequisites

- Docker and Docker Compose (simplest way to run everything), or:
- Python 3.12+ with [uv](https://docs.astral.sh/uv/)
- Node.js 22+ with pnpm (`corepack enable`)
- PostgreSQL 16
- Optional, for the AI features: a Google Cloud project with Vertex AI, Cloud
  Storage and Workflows enabled, and `gcloud auth application-default login`

## Running with Docker Compose

```bash
# Copy env files once and fill them in (see "Configuration" below)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Build images and start Postgres, migrations, seed, backend and frontend
docker compose up --build
```

- Frontend: http://localhost:3000
- Backend API / docs: http://localhost:8000/docs

```bash
docker compose down        # stop the stack
docker compose down -v     # also wipe the database (fresh DB + reseed on next start)
```

The backend and seed containers mount `~/.config/gcloud` read-only, so local
Google Cloud credentials are available to them.

## Running locally

### Backend (FastAPI)

```bash
cd backend
cp .env.example .env       # fill it in; DATABASE_URL must point to your Postgres
uv sync                    # install dependencies
uv run python -m app.seed  # create the seed admin and evaluator (idempotent)
uv run uvicorn app.main:app --reload --port 8000
```

Migrations are applied automatically when the backend starts. API docs are at
http://localhost:8000/docs.

### Frontend (Next.js)

```bash
cd frontend
corepack enable            # first time only
pnpm install
pnpm dev                   # http://localhost:3000
```

## Configuration

Each app reads its own `.env` (gitignored); start from the `.env.example` next
to it.

**Backend** (`backend/.env`):

| Variable | Purpose |
| --- | --- |
| `AUTH_SECRET` | **Required.** Signs auth and password-reset tokens |
| `SEED_ADMIN_*`, `SEED_EVALUATOR_*` | **Required.** Name, email and password of the seed users |
| `DATABASE_URL` | Async Postgres URL; defaults to the docker-compose `db` service |
| `FRONTEND_URL` | Used in email links and CORS |
| `COOKIE_SECURE`, `COOKIE_SAMESITE` | Auth cookie flags (`COOKIE_SECURE=true` behind HTTPS) |
| `SMTP_*` | Outgoing email; with `SMTP_HOST` empty, emails are printed to the console |
| `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` | Project/region for every Google Cloud feature; empty disables them (503) without blocking startup |
| `GCS_BUCKET`, `GCS_BUCKET_FOLDER_*` | Bucket and folders for applicant files and pautas |
| `GEMINI_MODEL`, `GEMINI_TIMEOUT_SECONDS` | Gemini model and timeout for pauta drafts and explanations |
| `WORKFLOWS_NAME` | Evaluation workflow to start; empty makes "Evaluar" answer 503 |
| `INTERNAL_API_TOKEN` | Shared secret the pipeline's notify function uses to call back the backend |
| `NEO4J_DATABASE_*`, `EMBEDDING_MODEL` | Used by the data pipeline (knowledge graph and embeddings) |

**Frontend** (`frontend/.env`):

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_BACKEND_URL` | Backend URL used by the browser |
| `BACKEND_INTERNAL_URL` | Backend URL used by the Next.js server; when set at build time, the frontend also proxies `/api/v1/*` to it |

## Development

### Backend

```bash
cd backend
uv run pytest                                          # all tests
uv run pytest tests/test_health.py                     # one file
uv run alembic revision --autogenerate -m "message"    # new migration
uv run alembic upgrade head                            # apply migrations by hand
uv run black app && uv run isort app && uv run flake8 app --config=.flake8
```

### Frontend

```bash
cd frontend
pnpm lint
pnpm format          # prettier --write
pnpm format:check
pnpm build && pnpm start
```

### Pre-commit hooks

[pre-commit](https://pre-commit.com/) runs isort/black/flake8 on `backend/app`
and prettier/eslint on the frontend sources before each commit:

```bash
pip install pre-commit
pre-commit install
pre-commit run --all-files   # first run downloads the tools, so it takes longer
```

## Architecture

### Data model

All models live in `backend/app/db.py`:

- **User** — the fastapi-users table, which is also the profile and
  permissions model: `role` (`admin` or `evaluador`), RUT, position,
  institution, and granular admin permission flags (`can_create_admins`,
  `can_manage_work_groups`, `can_view_all_processes`, ...).
- **WorkGroup** — a team of evaluators (**WorkGroupMember**) run by one or more
  admins (**WorkGroupManager**). Processes and pautas are shared through it.
- **Guideline** (*pauta*) — an evaluation rubric whose document is stored in
  GCS. Either system-wide or owned by a user.
- **EvaluationProcess** — one hiring process: job profile, applicants
  spreadsheet, pauta, results and the Workflows execution that produced them.
  Status moves `draft → eval_ready → in_evaluation → completed`, with a
  separate `archived` state. A failed run goes back to `eval_ready` with the
  error recorded.

### Auth and roles

Login uses an HTTP-only cookie backed by a server-side session table, so
sessions can be revoked. New users are invited by email and complete their
profile on first login (`/onboarding`). Admin capability is split into
permission flags: being an admin only opens the admin area, and each admin
endpoint checks the specific flag it needs.

Several resources expose two parallel routers: an **admin** router (wider
access, permission-gated) and a **me** router (the current user's own scope).
The frontend picks one based on the `my_access` field returned with the
resource.

In the frontend, the `(admin)` and `(evaluador)` route groups each check the
session in their layout and redirect to `/login`, `/onboarding` or the other
area as needed. Every backend call goes through the typed client in
`frontend/lib/api/`.

### Evaluation pipeline

```
preprocessing → enrichment → [ lexical | semantic | coverage ] → fusion ─┐
                          └→ guideline ───────────────────────────────────┴→ notify → backend callback
```

Each stage is a Cloud Run Job chained by Cloud Workflows. Stages talk to each
other only through the process folder in the bucket. The backend starts the
workflow (`app/services/workflows.py`). When the run ends, the `notify` Cloud
Function calls the backend's internal callback endpoint, authenticated with
`INTERNAL_API_TOKEN`. Details: [`backend/data/README.md`](backend/data/README.md)
and [`backend/data/gcp_workflow/README.md`](backend/data/gcp_workflow/README.md).

### AI features in the web app

- **Pauta drafting** (`app/services/gemini_service.py`): Gemini with a
  structured response schema drafts a pauta from the job description.
- **Applicant explanations** (`app/services/explain.py`): Gemini writes a
  Spanish narrative of why an applicant got their scores and rank. It does not
  re-score anything, and each narrative is stored in the bucket after the first
  request.

Blocking SDK calls run off the event loop with `asyncio.to_thread`.

## Deployment

The web app (frontend, backend, Cloud SQL) is deployed to Cloud Run with the
`gcloud` scripts in [`deploy/`](deploy/README.md). In deployed environments the
frontend proxies `/api/v1/*` to the backend, so the auth cookie stays
first-party. The evaluation pipeline is deployed separately from
[`backend/data/gcp_workflow`](backend/data/gcp_workflow/README.md).

## License

MIT — see [LICENSE](LICENSE).
